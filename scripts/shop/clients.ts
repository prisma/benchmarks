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
import {
  clientNameOf,
  type FailedRequests,
  type Measurement,
  type Task,
  type Way,
} from './results.ts';

/** `pg`, Prisma 7, or a build of Prisma 8. */
export interface Tool {
  readonly name: Measurement['tool']['name'];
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
  /** The requests that this way changes, if not all. The others are measured only within the whole traffic. */
  readonly requestsAlone?: readonly string[];
  /** Requests that are done with the option only when they are measured alone, and in the whole traffic as in the main way. */
  readonly requestsWithOptionOnlyAlone?: readonly Task[];
  /** For some requests, by their name, another way to do them. The server has it beside the usual one. It is measured alone, and is no part of the whole traffic. */
  readonly otherWays?: Readonly<Record<string, Way>>;
  /** If its server also does the cases of cases.ts. */
  readonly slowQueries?: {
    /** The file with its slow ways. Without it, the server does only the cases of the latest 3 orders, in its own way. */
    readonly slowWaysIn?: string;
    /** Its main way for the customers with their latest orders where the index on the customer is missing, if not the usual one. */
    readonly withoutCustomerIndex?: Way;
    /** Its better way for a later page by its number, if its call with an offset looks up what belongs to the skipped rows, too. */
    readonly idsFirst?: Way;
    /** Its better way for the latest orders of customers who have many, if one call with a limit reads them all. */
    readonly ordersInSql?: Way;
    /** The file with its faster options for loading a price list and importing a customer. */
    readonly fasterWritesIn?: string;
  };
  /** If it also makes the calls of shop/caller.ts: how to start the process for them. */
  readonly singleCalls?: { readonly command: string[] };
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

/** The requests that load related records. `relationJoins` changes only these. */
const RELATION_JOINS_REQUESTS = [
  ...['product page', 'category', 'add to cart', 'my orders', 'checkout'],
  'customers with their latest orders',
];

/**
 * The tasks that become slower when Prisma 8's query is prepared. In the whole traffic they are sent unprepared,
 * because one of them could hide what all others gain, and the result of the traffic names them. When they are
 * measured alone, they are sent prepared, to show the loss. Full measurements decide which tasks belong here, by the rule in
 * projects/benchmarks-page/architecture.md, "A prepared query that is slower", because short runs contradict
 * each other.
 */
const SLOWER_WHEN_PREPARED: Task[] = [
  // PostgreSQL then can't use the index of only the open orders (see shop/prisma8/prepared-queries.ts).
  'next order to pack',
];

const ordersInSql: Way = {
  ...{ role: 'faster option', option: 'orders in raw SQL' },
  code: 'shop/prisma7/other-ways.ts',
};

const fasterWaysFrom = (code: string): Record<string, Way> => ({
  'add to cart': { role: 'faster option', option: 'no lookup', code },
  category: { role: 'faster option', option: 'links counted', code },
  checkout: { role: 'faster option', option: 'fewer calls', code },
  'next order to pack': { role: 'faster option', option: 'one statement', code },
});

const idsFirstIn = (code: string): Way => ({ role: 'faster option', option: 'ids first', code });

/** Generates both clients of Prisma 7. They differ only in the preview feature. */
async function generatePrisma7(): Promise<void> {
  const folder = join(root, 'shop/prisma7');
  const schema = readFileSync(join(folder, 'schema.prisma'), 'utf8');
  const output = 'output              = "./client"';
  if (!schema.includes(output)) {
    throw new Error(
      `Can't generate the client of Prisma 7 with relationJoins: scripts/shop/clients.ts looks in shop/prisma7/schema.prisma for \`${output}\`, with exactly these spaces, and didn't find it. Restore it, or change both files.`,
    );
  }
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
 * option. Of Prisma 8, only the first build has that. With `keepGoing`, a build that can't be installed is
 * among them, too, so that the others can still be measured.
 */
export async function prepareClients(
  builds: string[],
  { keepGoing = false } = {},
): Promise<Client[]> {
  const { dependencies } = readManifest(root);
  await generatePrisma7();
  const packages = packagesIn(readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'));
  const pg = { name: 'pg' as const, version: dependencies.pg, packages };
  const prisma7 = { name: 'Prisma 7' as const, version: dependencies['@prisma/client'], packages };
  const ways: (Omit<Client, 'name' | 'runtime' | 'command' | 'singleCalls'> & {
    app: string;
    singleCallsApp?: string;
  })[] = [
    {
      tool: pg,
      way: { role: 'main', code: 'shop/pg/calls.ts' },
      otherWays: {
        checkout: {
          ...{ role: 'slow way', option: 'same steps as Prisma' },
          code: 'shop/pg/other-ways.ts',
        },
      },
      slowQueries: {
        slowWaysIn: 'shop/pg/slow-ways.ts',
        withoutCustomerIndex: {
          ...{ role: 'main', option: 'orders in a second statement' },
          code: 'shop/pg/other-ways.ts',
        },
      },
      app: join(root, 'shop/pg/app.ts'),
      singleCallsApp: join(root, 'shop/pg/single-calls-app.ts'),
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
      otherWays: {
        ...fasterWaysFrom('shop/prisma7/other-ways.ts'),
        'customers with their latest orders': ordersInSql,
        'product page': {
          ...{ role: 'faster option', option: 'three reads at once' },
          code: 'shop/prisma7/other-ways.ts',
        },
      },
      slowQueries: {
        slowWaysIn: 'shop/prisma7/slow-ways.ts',
        ordersInSql,
        fasterWritesIn: 'shop/prisma7/other-ways.ts',
      },
      app: join(root, 'shop/prisma7/app.ts'),
      singleCallsApp: join(root, 'shop/prisma7/single-calls-app.ts'),
    },
    {
      tool: prisma7,
      way: {
        role: 'faster option',
        option: 'relationJoins',
        code: 'shop/prisma7/relation-joins-app.ts',
      },
      app: join(root, 'shop/prisma7/relation-joins-app.ts'),
      requestsAlone: RELATION_JOINS_REQUESTS,
      slowQueries: {},
    },
  ];
  const failed: FailedBuild[] = [];
  const installed = await prepareBuilds(
    builds,
    SHOP_APPS,
    keepGoing ? (each) => failed.push(each) : undefined,
  );
  const prisma8 = [
    ...installed.map((build) => ({
      tool: {
        name: 'Prisma 8' as const,
        version: build.version,
        build: build.name,
        commit: build.commit,
        buildFolder: build.folder,
        packages: packagesOf(build),
      },
      folder: join(build.folder, 'shop/prisma8'),
    })),
    ...failed.map(({ name, version = 'unknown', commit, error }) => ({
      tool: {
        ...{
          name: 'Prisma 8' as const,
          version,
          build: name,
          ...(commit && { commit }),
          packages: [],
        },
      },
      ...{ folder: '', installError: error.message },
    })),
  ];
  for (const { folder, ...about } of prisma8) {
    ways.push({
      ...about,
      way: { role: 'main', code: 'shop/prisma8/calls.ts' },
      otherWays: fasterWaysFrom('shop/prisma8/other-ways.ts'),
      slowQueries: {
        slowWaysIn: 'shop/prisma8/slow-ways.ts',
        idsFirst: idsFirstIn('shop/prisma8/other-ways.ts'),
        fasterWritesIn: 'shop/prisma8/other-ways.ts',
      },
      app: join(folder, 'app.ts'),
      singleCallsApp: join(folder, 'single-calls-app.ts'),
    });
    // Not the first that could be installed, or another build would have the option in such a night.
    if (about.tool.build !== builds[0]) continue;
    ways.push({
      ...about,
      way: {
        ...{ role: 'faster option', option: 'prepared queries' },
        code: 'shop/prisma8/prepared-queries.ts',
      },
      app: join(folder, 'prepared-queries-app.ts'),
      requestsWithOptionOnlyAlone: SLOWER_WHEN_PREPARED,
    });
  }
  const runtimes = [
    { name: `Node ${pinnedVersion('node')}`, program: process.execPath },
    // Not `.bin/bun`: that is a script which starts Bun, and stopping it would leave Bun running.
    { name: `Bun ${pinnedVersion('bun')}`, program: join(root, 'node_modules/bun/bun') },
  ];
  return ways.flatMap(({ app, singleCallsApp, ...about }) =>
    runtimes.map((runtime) => ({
      ...about,
      name: clientNameOf(about.tool, about.way, runtime.name),
      runtime: runtime.name,
      command: [runtime.program, app],
      ...(singleCallsApp && { singleCalls: { command: [runtime.program, singleCallsApp] } }),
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
  readonly client: Client;
  readonly url: string;
  readonly pid: number;
  ask(method: 'GET' | 'POST', path: string, token?: string): Promise<Reply>;
  /** Waits until the server has ended, and says how, with the last that it wrote to stderr. */
  howItEnded(): Promise<string>;
  stop(): void;
}

export const LONGEST_ERROR = 2000;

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
export interface Limits {
  readonly cores: number[];
  readonly memoryGb: number;
}

/** A request that takes longer has failed, here and under load. */
export const REQUEST_TIMEOUT_SECONDS = 10;

/** Starts the server of a client for the shop at `databaseUrl`. With `youngDatabaseUrl`, it also has a young shop. */
export async function startShop(
  client: Client,
  databaseUrl: string,
  { limits, youngDatabaseUrl }: { limits?: Limits; youngDatabaseUrl?: string } = {},
): Promise<ShopServer> {
  const { name, command } = client;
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
    ...{ client, url, pid, stop },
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
