import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Apps, packagesOf, prepareBuilds, readManifest, root } from '../builds.ts';
import { startApp } from '../clients.ts';
import { packagesIn } from '../lockfiles.ts';
import { run } from '../processes.ts';
import { pinnedVersion } from '../tools.ts';
import type { FailedRequests, Way } from './results.ts';

/** `pg`, Prisma 7, or a build of Prisma 8. */
export interface Tool {
  readonly name: string;
  readonly version: string;
  /** Of Prisma 8: the build as it was asked for, such as `latest` or `dev`, and its commit of prisma/orm. */
  readonly build?: string;
  readonly commit?: string;
  /** Of Prisma 8: the folder where this build is installed. */
  readonly buildFolder?: string;
  /** All packages that are installed with it, as `name@version`. */
  readonly packages: string[];
}

/** One way of using a tool, on one runtime. */
export interface Client {
  readonly name: string;
  readonly tool: Tool;
  readonly way: Way;
  /** The names of the requests that the way changes, if not all. The others aren't measured alone. */
  readonly onlyRequests?: readonly string[];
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

/** Those that load related records. */
const RELATION_JOINS_REQUESTS = [
  ...['product page', 'category', 'add to cart', 'my orders', 'checkout'],
  'customers with their latest orders',
];

/** Generates both clients of Prisma 7. They differ only in the preview feature. */
async function generatePrisma7(): Promise<void> {
  const folder = join(root, 'shop/prisma7');
  const schema = readFileSync(join(folder, 'schema.prisma'), 'utf8');
  const output = 'output              = "./client"';
  if (!schema.includes(output)) throw new Error(`shop/prisma7/schema.prisma has no line ${output}`);
  writeFileSync(
    join(folder, 'relation-joins.prisma'),
    schema.replace(
      output,
      'output              = "./client-relation-joins"\n  previewFeatures     = ["relationJoins"]',
    ),
  );
  for (const file of ['schema.prisma', 'relation-joins.prisma']) {
    await run(['pnpm', 'prisma', 'generate', '--schema', `shop/prisma7/${file}`], root);
  }
}

/**
 * `pg`, Prisma 7 and the named builds of Prisma 8, each on Node and on Bun, and each also with its faster
 * option. Of Prisma 8, only the first build has that.
 */
export async function prepareClients(builds: string[]): Promise<Client[]> {
  const { dependencies } = readManifest(root);
  await generatePrisma7();
  const packages = packagesIn(readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'));
  const pg = { name: 'pg', version: dependencies.pg, packages };
  const prisma7 = { name: 'Prisma 7', version: dependencies['@prisma/client'], packages };
  const ways: (Pick<Client, 'tool' | 'way' | 'onlyRequests'> & { app: string })[] = [
    {
      tool: pg,
      way: { role: 'main', code: 'shop/pg/calls.ts' },
      app: join(root, 'shop/pg/app.ts'),
    },
    {
      tool: pg,
      way: {
        ...{ role: 'faster option', option: 'named statements' },
        code: 'shop/pg/named-statements.ts',
      },
      app: join(root, 'shop/pg/named-statements-app.ts'),
    },
    {
      tool: prisma7,
      way: { role: 'main', code: 'shop/prisma7/calls.ts' },
      app: join(root, 'shop/prisma7/app.ts'),
    },
    {
      tool: prisma7,
      way: { role: 'faster option', option: 'relationJoins', code: 'shop/prisma7/calls.ts' },
      app: join(root, 'shop/prisma7/relation-joins-app.ts'),
      onlyRequests: RELATION_JOINS_REQUESTS,
    },
  ];
  for (const [i, build] of (await prepareBuilds(builds, SHOP_APPS)).entries()) {
    const tool = {
      name: 'Prisma 8',
      version: build.version,
      build: build.name,
      commit: build.commit,
      buildFolder: build.folder,
      packages: packagesOf(build),
    };
    const folder = join(build.folder, 'shop/prisma8');
    ways.push({
      tool,
      way: { role: 'main', code: 'shop/prisma8/calls.ts' },
      app: join(folder, 'app.ts'),
    });
    if (i > 0) continue;
    ways.push({
      tool,
      way: {
        ...{ role: 'faster option', option: 'prepared queries' },
        code: 'shop/prisma8/prepared-queries.ts',
      },
      app: join(folder, 'prepared-queries-app.ts'),
    });
  }
  const runtimes = [
    { name: `Node ${pinnedVersion('node')}`, program: process.execPath },
    // Not `.bin/bun`: that is a script which starts Bun, and stopping it would leave Bun running.
    { name: `Bun ${pinnedVersion('bun')}`, program: join(root, 'node_modules/bun/bun') },
  ];
  return ways.flatMap(({ app, ...about }) =>
    runtimes.map((runtime) => ({
      ...about,
      name: `${nameOf(about)} on ${runtime.name}`,
      runtime: runtime.name,
      command: [runtime.program, app],
    })),
  );
}

/** Such as `Prisma 8.0.1 with prepared queries`. */
const nameOf = ({ tool, way }: Pick<Client, 'tool' | 'way'>) =>
  `${tool.name.replace(/ \d+$/, '')} ${tool.version}${way.option ? ` with ${way.option}` : ''}`;

/**
 * Runs a command in a control group of its own. Both runtimes adapt their garbage collection to its
 * memory, and Linux counts the CPU time of all that runs in it. The command keeps its process id.
 */
export const withMemoryLimit = (memoryGb: number): string[] => [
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

/** The server of a client, for the shop at `databaseUrl`, and perhaps for a young one beside it. */
export async function startShop(
  { name, command }: Client,
  databaseUrl: string,
  { limits, youngDatabaseUrl }: { limits?: Limits; youngDatabaseUrl?: string } = {},
): Promise<ShopServer> {
  process.env['SHOP_DATABASE_URL'] = databaseUrl;
  if (youngDatabaseUrl !== undefined) process.env['SHOP_YOUNG_DATABASE_URL'] = youngDatabaseUrl;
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

/** The young shop beside the main one, on the same server. */
export const youngShopOf = (shop: ShopServer): ShopServer => ({
  ...shop,
  url: `${shop.url}/young`,
  ask: (method, path, token) => shop.ask(method, `/young${path}`, token),
});
