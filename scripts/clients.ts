import { join } from 'node:path';
import type { Readable } from 'node:stream';
import { setTimeout } from 'node:timers/promises';
import { type Build, readManifest, root } from './builds.ts';
import { run, start } from './processes.ts';
import { SERVER_FLAGS } from './tools.ts';

const START_TIMEOUT_MS = 30_000;
export const REQUEST_TIMEOUT_MS = 10_000;

/** One column of the comparison, and how to start its app. */
export interface Client {
  readonly name: string;
  readonly version: string;
  readonly folder: string;
  /** The commit of prisma/orm, for Prisma 8. */
  readonly commit: string | undefined;
  readonly app: string;
}

/** `pg` and Prisma 7, whose client this generates. */
export async function prepareReferences(): Promise<Client[]> {
  await run(['pnpm', 'prisma', 'generate', '--schema', 'apps/prisma7.prisma'], root);
  const { dependencies } = readManifest(root);
  return [
    { name: 'pg', version: dependencies.pg, folder: root, commit: undefined, app: 'pg.ts' },
    {
      name: 'prisma7',
      version: dependencies['@prisma/client'],
      folder: root,
      commit: undefined,
      app: 'prisma7.ts',
    },
  ];
}

export const copyOf = (name: string): string => `${name} (copy)`;

/** The builds in the order given, with the first one twice, so that the report shows the noise. */
export function withCopy<T extends { readonly name: string }>(builds: T[]): T[] {
  return builds.flatMap((build, i) =>
    i === 0 ? [build, { ...build, name: copyOf(build.name) }] : [build],
  );
}

export const prisma8 = (build: Build): Client => ({ ...build, app: 'prisma8.ts' });

export interface Server {
  readonly name: string;
  readonly url: string;
  get(path: string): Promise<unknown>;
  failure(what: string): Error;
  stop(): void;
}

const portPrintedOn = (stdout: Readable, onOutput?: (text: string) => void) =>
  new Promise<string>((resolve) => {
    let printed: string | undefined = '';
    stdout.on('data', (data) => {
      onOutput?.(String(data));
      if (printed === undefined) return;
      printed += data;
      const port = /^(\d+)\r?\n/m.exec(printed)?.[1];
      if (port === undefined) return;
      printed = undefined;
      resolve(port);
    });
  });

/** Starts an app that prints the port on which it listens, on a line of its own, and waits for that. */
export async function startApp(
  name: string,
  cores: number[],
  command: string[],
  onOutput?: (text: string) => void,
) {
  const { pid, stdout, ended, failure, stop } = start(name, cores, command);
  const port = await Promise.race([
    portPrintedOn(stdout, onOutput),
    ended.then((how) => Promise.reject(failure(`did not start: it ${how ?? 'ended'}`))),
    setTimeout(START_TIMEOUT_MS, undefined, { ref: false }).then(() =>
      Promise.reject(failure('did not start in time')),
    ),
  ]);
  return { url: `http://127.0.0.1:${port}`, pid, ended, failure, stop };
}

export async function startServer({ name, folder, app }: Client, cores: number[]): Promise<Server> {
  const command = [process.execPath, ...SERVER_FLAGS, join(folder, 'apps', app)];
  const { url, failure, stop } = await startApp(name, cores, command);
  return {
    name,
    url,
    failure,
    stop,
    async get(path) {
      const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const response = await fetch(`${url}/${path}`, { signal }).catch((error) => {
        throw failure(`did not answer ${path}: ${error.message}`);
      });
      if (!response.ok) throw failure(`failed on ${path}: ${await response.text()}`);
      return response.json();
    },
  };
}
