import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Apps, packagesOf, prepareBuilds, readManifest, root } from '../builds.ts';
import { startApp } from '../clients.ts';
import { packagesIn } from '../lockfiles.ts';
import { run } from '../processes.ts';
import { pinnedVersion } from '../tools.ts';
import type { Failed } from './results.ts';

/** `pg`, Prisma 7, or a build of Prisma 8. */
export interface Tool {
  readonly name: string;
  readonly version: string;
  /** Of Prisma 8: the build as it was asked for, such as `latest` or `dev`, and its commit of prisma/orm. */
  readonly build?: string;
  readonly commit?: string;
  /** And where it is installed. */
  readonly folder?: string;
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
}

const SHOP_APPS: Apps = {
  folder: 'shop',
  exclude: /^(pg|prisma7|.*\.sql$)/,
  config: 'prisma8/prisma.config.ts',
  buildsFolder: 'shop',
};

/** `pg`, Prisma 7 and the named builds of Prisma 8, each on Node and on Bun. */
export async function prepareClients(builds: string[]): Promise<Client[]> {
  const { dependencies } = readManifest(root);
  await run(['pnpm', 'prisma', 'generate', '--schema', 'shop/prisma7/schema.prisma'], root);
  const packages = packagesIn(readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'));
  const tools: { tool: Tool; app: string }[] = [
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
    ...(await prepareBuilds(builds, SHOP_APPS)).map((build) => ({
      tool: {
        name: 'Prisma 8',
        version: build.version,
        build: build.name,
        commit: build.commit,
        folder: build.folder,
        code: 'shop/prisma8/calls.ts',
        packages: packagesOf(build),
      },
      app: join(build.folder, 'shop/prisma8/app.ts'),
    })),
  ];
  const runtimes = [
    { name: `Node ${pinnedVersion('node')}`, program: process.execPath },
    // Not `.bin/bun`: that is a script which starts Bun, and stopping it would leave Bun running.
    { name: `Bun ${pinnedVersion('bun')}`, program: join(root, 'node_modules/bun/bun') },
  ];
  return tools.flatMap(({ tool, app }) =>
    runtimes.map((runtime) => ({
      name: `${tool.name.replace(/ \d+$/, '')} ${tool.version} on ${runtime.name}`,
      tool,
      runtime: runtime.name,
      command: [runtime.program, app],
    })),
  );
}

/**
 * Runs a command in a control group of its own. Both runtimes adapt their garbage collection to its
 * memory, and Linux counts the CPU time of all that runs in it. The command keeps its process id.
 */
export const inGroupOf = (memoryGb: number): string[] => [
  ...['systemd-run', '--user', '--scope', '--quiet', '--collect'],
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
  stop(): void;
}

/**
 * A server didn't start or answer, or answered wrongly to too many requests. Only who saw that throws
 * this: every other error says nothing about the tool.
 */
export class ToolFailed extends Error {
  readonly failed: Failed | undefined;
  constructor(message: string, failed?: Failed) {
    super(message);
    this.failed = failed;
  }
}

/** What the server may use. Without it, it isn't limited. */
interface Limits {
  readonly cores: number[];
  readonly memoryGb: number;
}

/** A request that takes longer has failed, here and under load. */
export const REQUEST_LIMIT_SECONDS = 10;

export async function startShop(
  { name, command }: Client,
  databaseUrl: string,
  limits?: Limits,
): Promise<ShopServer> {
  process.env['SHOP_DATABASE_URL'] = databaseUrl;
  const limited = limits ? [...inGroupOf(limits.memoryGb), ...command] : command;
  const { url, pid, failure, stop } = await startApp(name, limits?.cores ?? [], limited).catch(
    (error: Error) => {
      throw new ToolFailed(error.message);
    },
  );
  if (pid === undefined) throw failure('has no process');
  return {
    url,
    pid,
    stop,
    async ask(method, path, token) {
      try {
        const response = await fetch(`${url}${path}`, {
          method,
          ...(token !== undefined && { headers: { authorization: `Bearer ${token}` } }),
          signal: AbortSignal.timeout(REQUEST_LIMIT_SECONDS * 1000),
        });
        return { status: response.status, body: await response.json() };
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        throw new ToolFailed(failure(`did not answer ${method} ${path}: ${why}`).message);
      }
    },
  };
}
