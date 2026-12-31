import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../builds.ts';
import { NO_TELEMETRY, run } from '../processes.ts';

/** What schema.sql has and prisma7/schema.prisma can't say, or only with a preview feature. */
const NOT_IN_PRISMA_7 = [
  'only in the database: Order, sql-index order_open',
  'only in the database: Product, sql-check-constraint product_stock',
];

const PRISMA_7_CONFIG = `import { definePrismaConfig } from '@prisma/cli-engine';
import { defineConfig, postgres16, postgresDriver, prisma7Schema } from '@prisma/orm-postgres/config';

const requiredCapabilities = [...postgres16, ...postgresDriver];
const contract = prisma7Schema('./schema.prisma', { requiredCapabilities });
export default definePrismaConfig({ orm: defineConfig({ contract }) });
`;

interface Part {
  readonly nodeKind: string;
  readonly name?: string;
  /** The name as the contract has it. Prisma 8 adds a hash to it in the database. */
  readonly prefix?: string;
  readonly unique?: boolean;
}

export interface Issue {
  readonly path: string[];
  readonly expected?: Part;
  readonly actual?: Part;
}

/** Leaves out what differs only in the hash that Prisma 8 adds to names, and names the rest. */
export function withoutHashes(issues: readonly Issue[]): string[] {
  const keyOf = ({ path }: Issue, { prefix, name = prefix, ...rest }: Part) =>
    JSON.stringify([path.slice(0, -1), { ...rest, name: prefix ?? name }], (_, value) =>
      value !== null && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort())
        : value,
    );
  const keysOf = (side: 'expected' | 'actual') =>
    new Set(issues.flatMap((each) => (each[side] ? keyOf(each, each[side]) : [])));
  const [expected, actual] = [keysOf('expected'), keysOf('actual')];
  return issues.flatMap((issue) => {
    const part = issue.expected ?? issue.actual;
    if (part === undefined) return JSON.stringify(issue);
    const key = keyOf(issue, part);
    if (expected.has(key) && actual.has(key)) return [];
    const place =
      issue.expected && issue.actual
        ? 'different in the database'
        : issue.expected
          ? 'not in the database'
          : 'only in the database';
    const name = part.prefix ?? part.name ?? '';
    return `${place}: ${issue.path[2] ?? issue.path.join('/')}, ${part.nodeKind} ${name}`.trim();
  });
}

/**
 * Prisma 7 makes a unique index where SQL and Prisma 8 make a unique constraint, and foreign keys that act when
 * the other row is deleted or gets another id. No request of the shop does either, so both count as the same.
 */
export function withoutHabitsOfPrisma7(issues: readonly Issue[]): Issue[] {
  return issues
    .filter(
      ({ expected, actual }) =>
        !(expected?.nodeKind === 'sql-foreign-key' && actual?.nodeKind === 'sql-foreign-key'),
    )
    .map((issue) => {
      if (issue.expected?.unique !== true) return issue;
      const { unique: _, ...expected } = issue.expected;
      return { ...issue, expected: { ...expected, nodeKind: 'sql-unique' } };
    });
}

interface Verified {
  readonly result?: {
    readonly schemaVerification: string;
    readonly spaces: { readonly issues: Issue[] }[];
    readonly unclaimed: unknown[];
  };
}

/** What `prisma db verify` finds. It fails when it finds something, so its exit code says nothing here. */
function verify(folder: string, config: string, databaseUrl: string) {
  const { stdout, stderr } = spawnSync(
    process.execPath,
    [
      ...['prisma.mjs', 'db', 'verify', '--schema-only', '--strict', '--json'],
      ...['--config', config, '--db', databaseUrl],
    ],
    { cwd: folder, encoding: 'utf8', timeout: 60_000, env: { ...process.env, ...NO_TELEMETRY } },
  );
  const { result } = JSON.parse(stdout || '{}') as Verified;
  if (result?.schemaVerification !== 'performed') {
    throw new Error(`prisma db verify did not compare the tables: ${stdout}${stderr}`);
  }
  if (result.unclaimed.length > 0) {
    throw new Error(`${config} doesn't know ${JSON.stringify(result.unclaimed)}`);
  }
  return result.spaces.flatMap(({ issues }) => issues);
}

/**
 * Where the tables that schema.sql made differ from what Prisma 7 and Prisma 8 are told about them. The
 * build of Prisma 8 in `folder` compares both, because it can also read a schema of Prisma 7.
 */
export async function differencesOf(folder: string, databaseUrl: string): Promise<string[]> {
  const prisma7 = join(folder, 'shop/prisma7');
  const config = 'shop/prisma7/prisma.config.ts';
  mkdirSync(prisma7, { recursive: true });
  copyFileSync(join(root, 'shop/prisma7/schema.prisma'), join(prisma7, 'schema.prisma'));
  writeFileSync(join(folder, config), PRISMA_7_CONFIG);
  await run([process.execPath, 'prisma.mjs', 'contract', 'emit', '--config', config], folder);
  const inPrisma7 = withoutHashes(withoutHabitsOfPrisma7(verify(folder, config, databaseUrl)));
  return [
    ...inPrisma7
      .filter((each) => !NOT_IN_PRISMA_7.includes(each))
      .map((each) => `prisma7/schema.prisma: ${each}`),
    ...withoutHashes(verify(folder, 'shop/prisma8/prisma.config.ts', databaseUrl)).map(
      (each) => `prisma8/contract.prisma: ${each}`,
    ),
  ];
}
