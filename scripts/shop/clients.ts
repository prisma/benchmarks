import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Apps,
  type FailedBuild,
  output,
  packagesOf,
  prepareBuilds,
  readManifest,
  root,
} from '../builds.ts';
import { startApp } from '../clients.ts';
import { packagesIn } from '../lockfiles.ts';
import { run } from '../processes.ts';
import { pinnedVersion } from '../tools.ts';
import { type FailedRequests, toolNameOf } from './results.ts';

/** `pg`, Prisma 7, or a build of Prisma 8. */
export interface Tool {
  readonly name: string;
  readonly version: string;
  /** Of Prisma 8: the build as it was asked for, such as `latest` or `dev`, and its commit of prisma/orm. */
  readonly build?: string;
  readonly commit?: string;
  /** Of Prisma 8: the folder where this build is installed. */
  readonly buildFolder?: string;
  /** Its database calls, in this repository. */
  readonly code: string;
  /** All packages that are installed with it, as `name@version`. */
  readonly packages: string[];
}

/** One tool on one runtime. */
export interface Client {
  readonly name: string;
  readonly tool: Tool;
  /** Its name and version. */
  readonly runtime: string;
  readonly command: string[];
  /** Why it can't be started: its build could not be installed. */
  readonly installError?: string;
}

const SHOP_APPS: Apps = {
  folder: 'shop',
  exclude: /^(pg|prisma7|.*\.sql$)/,
  config: 'prisma8/prisma.config.ts',
  buildsFolder: 'shop',
};

/**
 * `pg`, Prisma 7 and the named builds of Prisma 8, each on Node and on Bun. With `keepGoing`, a build that
 * can't be installed is among them, too, so that the others can still be measured.
 */
export async function prepareClients(
  builds: string[],
  { keepGoing = false } = {},
): Promise<Client[]> {
  const { dependencies } = readManifest(root);
  await run(['pnpm', 'prisma', 'generate', '--schema', 'shop/prisma7/schema.prisma'], root);
  const packages = packagesIn(readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'));
  const code = 'shop/prisma8/calls.ts';
  const failed: FailedBuild[] = [];
  const installed = await prepareBuilds(
    builds,
    SHOP_APPS,
    keepGoing ? (each) => failed.push(each) : undefined,
  );
  const tools: { tool: Tool; app: string; installError?: string }[] = [
    {
      tool: { name: 'pg', version: dependencies.pg, code: 'shop/pg/calls.ts', packages },
      app: join(root, 'shop/pg/app.ts'),
    },
    {
      tool: {
        name: 'Prisma 7',
        version: dependencies['@prisma/client'],
        code: 'shop/prisma7/calls.ts',
        packages,
      },
      app: join(root, 'shop/prisma7/app.ts'),
    },
    ...installed.map((build) => ({
      tool: {
        name: 'Prisma 8',
        version: build.version,
        build: build.name,
        commit: build.commit,
        buildFolder: build.folder,
        code,
        packages: packagesOf(build),
      },
      app: join(build.folder, 'shop/prisma8/app.ts'),
    })),
    ...failed.map(({ name, version = 'unknown', commit, error }) => ({
      tool: {
        ...{ name: 'Prisma 8', version, build: name, ...(commit && { commit }), code },
        packages: [],
      },
      app: '',
      installError: error.message,
    })),
  ];
  const runtimes = [
    { name: `Node ${pinnedVersion('node')}`, program: process.execPath },
    // Not `.bin/bun`: that is a script which starts Bun, and stopping it would leave Bun running.
    { name: `Bun ${pinnedVersion('bun')}`, program: join(root, 'node_modules/bun/bun') },
  ];
  return tools.flatMap(({ tool, app, installError }) =>
    runtimes.map((runtime) => ({
      name: `${toolNameOf(tool)} on ${runtime.name}`,
      tool,
      runtime: runtime.name,
      command: [runtime.program, app],
      ...(installError && { installError }),
    })),
  );
}

const PREPARED = join(output, 'shop-clients.json');

export const writePreparedClients = (clients: Client[]): void =>
  writeFileSync(PREPARED, JSON.stringify(clients));

export const readPreparedClients = (): Client[] => JSON.parse(readFileSync(PREPARED, 'utf8'));

/**
 * Runs a command in a control group of its own. Both runtimes adapt their garbage collection to its
 * memory, and Linux counts the CPU time of all that runs in it. The command keeps its process id.
 */
export const withMemoryLimit = (memoryGb: number): string[] => [
  // The slice lets nights/run.sh find what an earlier run left behind.
  ...['systemd-run', '--user', '--scope', '--quiet', '--collect', '--slice', 'shop-servers'],
  ...['--property', `MemoryMax=${memoryGb}G`, '--property', 'MemorySwapMax=0'],
];

export interface Reply {
  readonly status: number;
  readonly body: unknown;
}

export interface ShopServer {
  readonly url: string;
  readonly pid: number;
  ask(method: 'GET' | 'POST', path: string, token?: string): Promise<Reply>;
  /** Waits until the server has ended, and says how, with the last that it wrote to stderr. */
  howItEnded(): Promise<string>;
  stop(): void;
}

const LONGEST_ERROR = 2000;

/**
 * A server didn't start or answer, or too many of its requests failed. Throw it only where that was seen:
 * any other error counts as a fault of the benchmark, and not of the tool.
 */
export class ToolFailed extends Error {
  readonly failedRequests: FailedRequests | undefined;
  constructor(message: string, failedRequests?: FailedRequests) {
    super(message);
    this.failedRequests = failedRequests;
  }
}

/** The cores and the memory that a server may use. */
interface Limits {
  readonly cores: number[];
  readonly memoryGb: number;
}

/** A request that takes longer has failed, here and under load. */
export const REQUEST_TIMEOUT_SECONDS = 10;

export async function startShop(
  { name, command }: Client,
  databaseUrl: string,
  limits?: Limits,
): Promise<ShopServer> {
  process.env['SHOP_DATABASE_URL'] = databaseUrl;
  const limited = limits ? [...withMemoryLimit(limits.memoryGb), ...command] : command;
  const { url, pid, ended, failure, stop } = await startApp(
    name,
    limits?.cores ?? [],
    limited,
  ).catch((error: Error) => {
    throw new ToolFailed(error.message);
  });
  if (pid === undefined) throw failure('has no process');
  return {
    url,
    pid,
    stop,
    async howItEnded() {
      const how = `The server ${(await ended) ?? 'ended by itself'}`;
      const { message } = failure('');
      return `${how}. Its last output:\n${message.slice(-LONGEST_ERROR)}`;
    },
    async ask(method, path, token) {
      try {
        const response = await fetch(`${url}${path}`, {
          method,
          ...(token !== undefined && { headers: { authorization: `Bearer ${token}` } }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_SECONDS * 1000),
        });
        return { status: response.status, body: await response.json() };
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        throw new ToolFailed(failure(`did not answer ${method} ${path}: ${why}`).message);
      }
    },
  };
}
