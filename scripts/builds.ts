import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { packagesIn } from './lockfiles.ts';
import { run } from './processes.ts';
import { commitOf, PACKAGES, readPublished, versionOf } from './registry.ts';

/** A build of Prisma 8, installed and ready to run the apps. */
export interface Build {
  /** The name as it was typed, such as `latest`, `../orm` or `before`. */
  readonly name: string;
  readonly folder: string;
  readonly version: string;
  /** The commit of prisma/orm. */
  readonly commit: string;
}

/** The apps that a benchmark runs on its builds. Each build gets a copy, beside its packages. */
export interface Apps {
  /** Their folder in this repository, and in each build. */
  readonly folder: string;
  /** What in this folder isn't for Prisma 8. */
  readonly exclude: RegExp;
  /** The Prisma config in this folder. */
  readonly config: string;
  /** The folder in `.builds` for the builds. */
  readonly buildsFolder: string;
}

const TEN_REQUEST_APPS: Apps = {
  folder: 'apps',
  exclude: /^(pg|prisma7)/,
  config: 'shop.config.ts',
  buildsFolder: 'installed',
};

/** Where a build comes from: its version and commit, and what to install for each package. */
interface Source {
  readonly version: string;
  readonly commit: string;
  readonly packages: Record<string, string>;
}

export const root = resolve(import.meta.dirname, '..');
export const output = join(root, '.builds');
const keptFolder = (name: string) => join(output, 'kept', name);

export const readManifest = (folder: string) =>
  JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));

const isPath = (name: string) => name.includes('/');

/** A build that can't be installed. `version` and `commit` are missing if it failed before they were known. */
export interface FailedBuild {
  readonly name: string;
  readonly version?: string;
  readonly commit?: string;
  readonly error: Error;
}

/**
 * Installs the named builds of Prisma 8. A name with a `/` is the path of a checkout of prisma/orm,
 * which this builds. Any other is a build that `pnpm keep` kept, or a version or tag in the npm
 * registry. Every run installs all its builds again, so that they get their other packages at the
 * same moment, and differ only where they ask for something else. With `onFailure`, a build that
 * can't be installed is left out.
 */
export async function prepareBuilds(
  names: string[],
  apps = TEN_REQUEST_APPS,
  onFailure: (failed: FailedBuild) => void = ({ error }) => {
    throw error;
  },
): Promise<Build[]> {
  const installed = join(output, apps.buildsFolder);
  const sources: (Source & { name: string })[] = [];
  for (const [i, name] of names.entries()) {
    await findSource(name, join(output, 'checkouts', String(i + 1))).then(
      (source) => sources.push({ ...source, name }),
      (error) => onFailure({ name, error }),
    );
  }
  rmSync(installed, { recursive: true, force: true });
  const builds: Build[] = [];
  for (const [i, { name, version, commit, packages }] of sources.entries()) {
    const folder = join(installed, String(i + 1));
    console.error(`Installing ${name}, which is ${version}`);
    try {
      await install(folder, packages, apps);
      await addApps(folder, apps);
      builds.push({ name, folder, version, commit });
    } catch (error) {
      onFailure({ name, version, commit, error: error as Error });
    }
  }
  return builds;
}

/** Finds a build by its name. A checkout is packed into `folder`. */
async function findSource(name: string, folder: string): Promise<Source> {
  if (isPath(name)) return buildCheckout(name, folder);
  if (existsSync(join(keptFolder(name), 'build.json'))) return readPacked(keptFolder(name));
  const version = versionOf(name, await readPublished());
  if (version === undefined) {
    throw new Error(
      `There is no version, tag or kept build "${name}" of Prisma 8. Name a version such as 8.0.1, a tag such as latest or dev, or the path of a checkout of prisma/orm, with a "/". Kept builds: ${keptBuilds().join(', ') || 'none'}`,
    );
  }
  return { version, commit: await commitOf(version), packages: packageMap(() => version) };
}

function keptBuilds(): string[] {
  const folder = join(output, 'kept');
  return existsSync(folder) ? readdirSync(folder) : [];
}

/** Builds a checkout and keeps the result under `name`, which must be free. */
export async function keepBuild(name: string, path: string): Promise<void> {
  const reserved = ['pg', 'prisma7', ...Object.keys((await readPublished())['dist-tags'])];
  if (!/^[a-z][a-z0-9-]*$/.test(name) || reserved.includes(name) || !isPath(path)) {
    throw new Error(
      `Usage: pnpm keep <name> <path of a checkout of prisma/orm, such as ../orm>. The name takes small letters, digits and dashes, starts with a letter, and is none of ${reserved.join(', ')}`,
    );
  }
  const folder = keptFolder(name);
  if (existsSync(join(folder, 'build.json'))) {
    throw new Error(`There is a build "${name}" already. To replace it, delete ${folder}`);
  }
  await buildCheckout(path, folder);
}

/** The commit of a checkout, with `-dirty` when something in it was changed. */
export const commitAt = (checkout: string): Promise<string> =>
  run(['git', 'describe', '--always', '--dirty', '--abbrev=40', '--exclude=*'], checkout);

/** Builds a checkout, and packs it into `folder` as it would be published. */
async function buildCheckout(path: string, folder: string): Promise<Source> {
  const checkout = resolve(path);
  const sourceOf = (name: string) => join(checkout, 'packages/9-public/@prisma', name);
  if (!existsSync(sourceOf('orm-postgres'))) {
    throw new Error(`${checkout} is not a checkout of prisma/orm`);
  }
  if (!existsSync(join(checkout, 'node_modules'))) {
    throw new Error(`Run pnpm install in ${checkout} first`);
  }
  console.error(`Building ${checkout}`);
  const filters = PACKAGES.map((name) => `--filter=@prisma/${name}`);
  await run(['pnpm', 'turbo', 'run', 'build', ...filters, '--output-logs=errors-only'], checkout);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  for (const name of PACKAGES) {
    await run(['pnpm', 'pack', '--out', join(folder, `${name}.tgz`)], sourceOf(name));
  }
  const { version } = readManifest(sourceOf('orm-postgres'));
  const build = { version, commit: await commitAt(checkout) };
  writeFileSync(join(folder, 'build.json'), JSON.stringify(build));
  return readPacked(folder);
}

const readPacked = (folder: string): Source => ({
  ...JSON.parse(readFileSync(join(folder, 'build.json'), 'utf8')),
  packages: packageMap((name) => `file:${join(folder, `${name}.tgz`)}`),
});

const packageMap = (specifierOf: (name: string) => string): Record<string, string> =>
  Object.fromEntries(PACKAGES.map((name) => [`@prisma/${name}`, specifierOf(name)]));

/** Installs the packages in a folder of their own, by the rules that this repository has for its own. */
async function install(
  folder: string,
  packages: Record<string, string>,
  apps: Apps,
): Promise<void> {
  mkdirSync(folder, { recursive: true });
  const { packageManager, dependencies } = readManifest(root);
  const { pg } = dependencies;
  writeJson(join(folder, 'package.json'), {
    private: true,
    type: 'module',
    packageManager,
    dependencies: { ...packages, pg },
  });
  const rules = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8');
  const overrides = JSON.stringify({ ...packages, pg });
  writeFileSync(
    join(folder, 'pnpm-workspace.yaml'),
    `${rules}\nshamefullyHoist: true\noverrides: ${overrides}\n`,
  );
  writeJson(join(folder, 'tsconfig.json'), {
    extends: '../../../tsconfig.json',
    include: [apps.folder],
  });
  await run(['pnpm', 'install', '--ignore-scripts'], folder);
  const unlisted = readdirSync(join(folder, 'node_modules/@prisma')).filter(
    (found) => found.startsWith('orm-') && !PACKAGES.includes(found),
  );
  if (unlisted.length > 0) {
    throw new Error(
      `${unlisted.join()} came along as a dependency, so its version isn't known to be this build's. Add it to PACKAGES in scripts/registry.ts.`,
    );
  }
}

/** All packages that a build got, as `name@version`. */
export const packagesOf = ({ folder }: Build): string[] =>
  packagesIn(readFileSync(join(folder, 'pnpm-lock.yaml'), 'utf8'));

/** Every build runs the same apps, on contracts that it emitted itself. */
async function addApps(folder: string, apps: Apps): Promise<void> {
  const source = join(root, apps.folder);
  cpSync(source, join(folder, apps.folder), {
    recursive: true,
    filter: (path) => !apps.exclude.test(relative(source, path)),
  });
  const emit = "import { runOrmBin } from '@prisma/orm-toolchain/cli'; await runOrmBin();";
  writeFileSync(join(folder, 'prisma.mjs'), emit);
  await run(
    [
      process.execPath,
      'prisma.mjs',
      'contract',
      'emit',
      '--config',
      join(apps.folder, apps.config),
    ],
    folder,
  );
}

const writeJson = (file: string, value: unknown) =>
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
