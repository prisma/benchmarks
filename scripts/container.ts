import { spawnSync } from 'node:child_process';
import { stopAllAtExit } from './processes.ts';

const IMAGE =
  'docker.io/library/postgres:18.7@sha256:5bf055c7e002b432aea71501b03b09c53097f68e4456a87529efb48637fae579';
const NAME = 'prisma-benchmarks-postgres';

const succeeds = (program: string, ...args: string[]) =>
  spawnSync(program, args, { timeout: 30_000 }).status === 0;

/**
 * Starts PostgreSQL in a container on a free local port, and returns its address. The container ends
 * with this command. If the command was killed, the next one removes the container: only one runs at
 * a time, so one that exists has been left behind. `alternative` tells whoever has neither Docker nor
 * Podman what else they can do.
 */
export function startPostgres(alternative = ''): string {
  // `info` also fails where Docker is installed and not running.
  const program = ['docker', 'podman'].find((each) => succeeds(each, 'info'));
  if (program === undefined) {
    throw new Error(
      `The benchmark starts PostgreSQL with Docker or Podman, and neither is running here. Start one of them${alternative}.`,
    );
  }
  const remove = () => spawnSync(program, ['rm', '--force', '--volumes', NAME]);
  remove();
  stopAllAtExit();
  process.on('exit', remove);
  console.error(`Starting PostgreSQL with ${program}, which downloads it the first time`);
  const started = spawnSync(
    program,
    [
      ...['run', '--detach', '--rm', '--name', NAME, '--publish', '127.0.0.1::5432'],
      ...['--env', 'POSTGRES_HOST_AUTH_METHOD=trust', IMAGE],
    ],
    { encoding: 'utf8' },
  );
  if (started.status !== 0) {
    throw new Error(`${program} could not start PostgreSQL: ${started.stderr}`);
  }
  const { stdout } = spawnSync(program, ['port', NAME, '5432/tcp'], { encoding: 'utf8' });
  const [address = ''] = stdout.trim().split('\n');
  return `postgresql://postgres@${address}/postgres`;
}
