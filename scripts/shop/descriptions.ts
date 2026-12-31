import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { root } from '../builds.ts';
import { whereTheyDiffer } from '../check.ts';
import { NO_TELEMETRY, run } from '../processes.ts';

/** What schema.sql has and prisma7/schema.prisma can't say, or only with a preview feature. */
const NOT_IN_PRISMA_7 = [
  'only in the database: Order, sql-index order_open',
  'only in the database: Product, sql-check-constraint product_stock',
];

const CONFIG_FOR_PRISMA_7_SCHEMA = `import { definePrismaConfig } from '@prisma/cli-engine';
import { defineConfig, postgres16, postgresDriver, prisma7Schema } from '@prisma/orm-postgres/config';

const requiredCapabilities = [...postgres16, ...postgresDriver];
const contract = prisma7Schema('./schema.prisma', { requiredCapabilities });
export default definePrismaConfig({ orm: defineConfig({ contract }) });
`;

interface SchemaNode {
  readonly nodeKind: string;
  readonly name?: string;
  /** The name as the contract has it. Prisma 8 adds a hash to it in the database. */
  readonly prefix?: string;
  readonly unique?: boolean;
}

export interface Issue {
  readonly path: string[];
  readonly expected?: SchemaNode;
  readonly actual?: SchemaNode;
}

/** Describes each issue in a line of text, except those where only the hash that Prisma 8 adds to a name differs. */
export function describeDifferences(issues: readonly Issue[]): string[] {
  const keyOf = ({ path }: Issue, { prefix, name = prefix, ...rest }: SchemaNode) =>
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
    const name = part.prefix ?? part.name ?? '';
    const what = `${issue.path[2] ?? issue.path.join('/')}, ${part.nodeKind} ${name}`.trim();
    if (!issue.expected) return `only in the database: ${what}`;
    if (!issue.actual) return `not in the database: ${what}`;
    const [inSchema, inDatabase] = whereTheyDiffer(issue.expected, issue.actual);
    return `different: ${what}. The schema has ${inSchema}, and the database ${inDatabase}`;
  });
}

/**
 * Leaves out two differences that don't matter here. Prisma 7 makes a unique index where SQL and Prisma 8 make a
 * unique constraint, and both enforce the same. Its foreign keys also act when the row that they refer to is
 * deleted or gets another id, which no request of the shop does. An issue has two foreign keys only if their
 * columns and the columns that they refer to are the same.
 */
export function withoutKnownPrisma7Differences(issues: readonly Issue[]): Issue[] {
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

interface VerifyOutput {
  readonly result?: {
    readonly schemaVerification: string;
    readonly spaces: { readonly issues: Issue[] }[];
    readonly unclaimed: unknown[];
  };
}

/** What `prisma db verify` finds. It exits with an error both then and when it can't run, so only its output tells which. */
function schemaIssuesOf(folder: string, schema: string, databaseUrl: string) {
  const config = join(dirname(schema), 'prisma.config.ts');
  const { stdout, stderr } = spawnSync(
    process.execPath,
    [
      ...['prisma.mjs', 'db', 'verify', '--schema-only', '--strict', '--json'],
      ...['--config', config, '--db', databaseUrl],
    ],
    { cwd: folder, encoding: 'utf8', timeout: 60_000, env: { ...process.env, ...NO_TELEMETRY } },
  );
  const { result } = JSON.parse(stdout || '{}') as VerifyOutput;
  if (result?.schemaVerification !== 'performed') {
    throw new Error(`prisma db verify did not compare the tables: ${stdout}${stderr}`);
  }
  if (result.unclaimed.length > 0) {
    throw new Error(
      `The database has these, but ${schema} doesn't describe them: ${JSON.stringify(result.unclaimed)}`,
    );
  }
  return result.spaces.flatMap(({ issues }) => issues);
}

/**
 * Where the tables that schema.sql made differ from the schemas for Prisma 7 and Prisma 8. The
 * build of Prisma 8 in `folder` compares both, because it can also read a schema of Prisma 7.
 */
export async function schemaDifferencesOf(folder: string, databaseUrl: string): Promise<string[]> {
  const [prisma7, prisma8] = ['shop/prisma7/schema.prisma', 'shop/prisma8/contract.prisma'];
  const config = join(dirname(prisma7), 'prisma.config.ts');
  mkdirSync(join(folder, dirname(prisma7)), { recursive: true });
  copyFileSync(join(root, prisma7), join(folder, prisma7));
  writeFileSync(join(folder, config), CONFIG_FOR_PRISMA_7_SCHEMA);
  await run([process.execPath, 'prisma.mjs', 'contract', 'emit', '--config', config], folder);
  const issues = withoutKnownPrisma7Differences(schemaIssuesOf(folder, prisma7, databaseUrl));
  return [
    ...describeDifferences(issues)
      .filter((each) => !NOT_IN_PRISMA_7.includes(each))
      .map((each) => `${prisma7}: ${each}`),
    ...describeDifferences(schemaIssuesOf(folder, prisma8, databaseUrl)).map(
      (each) => `${prisma8}: ${each}`,
    ),
  ];
}
