import { join } from 'node:path';
import { type Apps, prepareBuilds, readManifest, root } from '../builds.ts';
import { startApp } from '../clients.ts';
import { run } from '../processes.ts';
import { pinnedVersion } from '../tools.ts';

/** One tool on one runtime. */
export interface Client {
  readonly name: string;
  readonly command: string[];
}

const SHOP: Apps = {
  folder: 'shop',
  others: /^(pg|prisma7|.*\.sql$)/,
  config: 'prisma8/prisma.config.ts',
  installed: 'shop',
};

/** `pg`, Prisma 7 and the named builds of Prisma 8, each on Node and on Bun. */
export async function prepareClients(builds: string[]): Promise<Client[]> {
  const { dependencies } = readManifest(root);
  await run(['pnpm', 'prisma', 'generate', '--schema', 'shop/prisma7/schema.prisma'], root);
  const tools = [
    { name: `pg ${dependencies.pg}`, app: join(root, 'shop/pg/app.ts') },
    {
      name: `Prisma ${dependencies['@prisma/client']}`,
      app: join(root, 'shop/prisma7/app.ts'),
    },
    ...(await prepareBuilds(builds, SHOP)).map(({ version, folder }) => ({
      name: `Prisma ${version}`,
      app: join(folder, 'shop/prisma8/app.ts'),
    })),
  ];
  // Bun's setting against usage data and crash reports. Those of the tools are in `NO_TELEMETRY`.
  process.env['DO_NOT_TRACK'] = '1';
  const runtimes = [
    { name: `Node ${pinnedVersion('node')}`, program: process.execPath },
    // Not the one in `.bin`, a script whose end would leave Bun running.
    { name: `Bun ${pinnedVersion('bun')}`, program: join(root, 'node_modules/bun/bun') },
  ];
  return tools.flatMap(({ name, app }) =>
    runtimes.map((runtime) => ({
      name: `${name} on ${runtime.name}`,
      command: [runtime.program, app],
    })),
  );
}

export interface Reply {
  readonly status: number;
  readonly body: unknown;
}

export interface Shop {
  ask(method: 'GET' | 'POST', path: string, token?: string): Promise<Reply>;
  stop(): void;
}

export async function startShop({ name, command }: Client, databaseUrl: string): Promise<Shop> {
  process.env['SHOP_DATABASE_URL'] = databaseUrl;
  const { url, failure, stop } = await startApp(name, [], command);
  return {
    stop,
    async ask(method, path, token) {
      const response = await fetch(`${url}${path}`, {
        method,
        ...(token !== undefined && { headers: { authorization: `Bearer ${token}` } }),
        signal: AbortSignal.timeout(10_000),
      }).catch((error) => {
        throw failure(`did not answer ${method} ${path}: ${error.message}`);
      });
      return { status: response.status, body: await response.json() };
    },
  };
}
