import { spawnSync } from 'node:child_process';
import { stopAllAtExit } from './processes.ts';

const IMAGE =
  'docker.io/library/postgres:18.7@sha256:5bf055c7e002b432aea71501b03b09c53097f68e4456a87529efb48637fae579';
const NAME = 'prisma-benchmarks-postgres';

const succeeds = (program: string, ...args: string[]) =>
  spawnSync(program, args, { timeout: 30_000 }).status === 0;

/** `alternative` tells whoever has neither Docker nor Podman what else they can do. */
export function findEngine(alternative = ''): string {
  // `info` also fails where Docker is installed and not running.
  const program = ['docker', 'podman'].find((each) => succeeds(each, 'info'));
  if (program === undefined) {
    throw new Error(
      `The benchmark starts PostgreSQL with Docker or Podman, and neither is running here. Start one of them${alternative}.`,
    );
  }
  return program;
}

/** Whether Docker or Podman runs without administrator rights. */
export function isEngineRootless(): boolean {
  const engine = findEngine();
  const says = (format: string) =>
    spawnSync(engine, ['info', '--format', format], { encoding: 'utf8' }).stdout;
  // The first is Podman's way to say it, and the second Docker's.
  return (
    says('{{.Host.Security.Rootless}}').trim() === 'true' ||
    says('{{.SecurityOptions}}').includes('rootless')
  );
}

/** Downloads the image of PostgreSQL, for a run that will have no internet. */
export function pullPostgres(): void {
  const { status, stderr } = spawnSync(findEngine(), ['pull', '--quiet', IMAGE], {
    encoding: 'utf8',
  });
  if (status !== 0) throw new Error(`Could not download PostgreSQL: ${stderr}`);
}

interface PostgresOptions {
  readonly alternative?: string;
  /** Whether PostgreSQL can be reached through a port of this machine. It can by default. */
  readonly isPublished?: boolean;
  /** For `docker run`. */
  readonly runOptions?: string[];
  /** What the container runs instead of its usual command. */
  readonly command?: string[];
}

/**
 * Starts PostgreSQL in a container. If `isPublished`, it gets a free local port, and its address is returned,
 * and otherwise an empty string. The container ends with this command. If the command was killed, the next one removes the container: only one runs at
 * a time, so one that exists has been left behind.
 */
export function startPostgres({
  alternative = '',
  isPublished = true,
  runOptions = [],
  command = [],
}: PostgresOptions = {}): string {
  const program = findEngine(alternative);
  const remove = () => spawnSync(program, ['rm', '--force', '--volumes', NAME]);
  remove();
  stopAllAtExit();
  process.on('exit', remove);
  console.error(`Starting PostgreSQL with ${program}, which downloads it the first time`);
  const started = spawnSync(
    program,
    [
      ...['run', '--detach', '--rm', '--name', NAME],
      ...(isPublished ? ['--publish', '127.0.0.1::5432'] : []),
      ...['--env', 'POSTGRES_HOST_AUTH_METHOD=trust', ...runOptions, IMAGE],
      ...command,
    ],
    { encoding: 'utf8' },
  );
  if (started.status !== 0) {
    throw new Error(`${program} could not start PostgreSQL: ${started.stderr}`);
  }
  if (!isPublished) return '';
  const { stdout } = spawnSync(program, ['port', NAME, '5432/tcp'], { encoding: 'utf8' });
  const [address = ''] = stdout.trim().split('\n');
  return `postgresql://postgres@${address}/postgres`;
}

/** What PostgreSQL runs in, such as `podman 4.9.3`, and the kind of network that leads to it. */
export function containerOfPostgres(): { engine: string; network: string } {
  // On some systems, the command `docker` is Podman, so the name comes from its answer, too.
  const { stdout } = spawnSync(findEngine(), ['--version'], { encoding: 'utf8' });
  const [, name, version] = /^(\w+) version ([\w.-]+)/i.exec(stdout) ?? [];
  if (name === undefined)
    throw new Error(`The version of the container engine is not known: ${stdout}`);
  return {
    engine: `${name.toLowerCase()} ${version}`,
    network: inspectPostgres('{{.HostConfig.NetworkMode}}'),
  };
}

/** What Docker or Podman say about the container that `startPostgres` started, in the given format. */
export function inspectPostgres(format: string): string {
  const { stdout, stderr, status } = spawnSync(
    findEngine(),
    ['inspect', '--format', format, NAME],
    { encoding: 'utf8' },
  );
  if (status !== 0) throw new Error(`Could not inspect the container of PostgreSQL: ${stderr}`);
  return stdout.trim();
}
