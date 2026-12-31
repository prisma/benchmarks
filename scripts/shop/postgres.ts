import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { containerOfPostgres, inspectPostgres, isRootless, startPostgres } from '../container.ts';
import { POSTGRES_SETTINGS } from './database.ts';
import type { Run } from './results.ts';

/** The container of PostgreSQL that is measured, and how this process reaches it. */
export interface MeasuredPostgres {
  readonly url: string;
  readonly pid: number;
  /** Whether this process runs in the network of the container. */
  readonly isInside: boolean;
  readonly container: Run['databaseContainer'];
}

const INSIDE = 'SHOP_POSTGRES';

/** What the process that started PostgreSQL says about it, in a process that `runInside` started. */
export const postgresFromOutside = (): MeasuredPostgres | undefined => {
  const told = process.env[INSIDE];
  return told === undefined ? undefined : JSON.parse(told);
};

/**
 * Starts PostgreSQL with its files in memory, on the given cores. Without administrator rights, connections
 * from outside would go through a program of Podman's that slows them down. So the container then has a network
 * without any way in or out, and whatever talks to PostgreSQL has to run inside (see `runInside`).
 */
export function startMeasuredPostgres(cores: number[]): MeasuredPostgres {
  const isInside = isRootless();
  const settings = Object.entries(POSTGRES_SETTINGS).flatMap((each) => ['-c', each.join('=')]);
  startPostgres({
    isPublished: !isInside,
    runOptions: [
      ...['--tmpfs', '/var/lib/postgresql:rw,size=4g', '--entrypoint', 'taskset'],
      ...(isInside ? ['--network', 'none'] : []),
    ],
    command: ['--cpu-list', cores.join(), 'docker-entrypoint.sh', 'postgres', ...settings],
  });
  const bridgeAddress = '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}';
  const host = isInside ? '127.0.0.1' : inspectPostgres(bridgeAddress);
  return {
    url: `postgresql://postgres@${host}:5432/postgres`,
    pid: Number(inspectPostgres('{{.State.Pid}}')),
    isInside,
    container: containerOfPostgres(),
  };
}

/** Runs the command of this process again in the network of PostgreSQL, and returns its exit code. */
export async function runInside(postgres: MeasuredPostgres): Promise<number> {
  const enter = ['--preserve-credentials', '--user', '--net', '--target', String(postgres.pid)];
  const command = [process.execPath, ...process.execArgv, ...process.argv.slice(1)];
  const child = spawn('nsenter', [...enter, ...command], {
    stdio: 'inherit',
    env: { ...process.env, [INSIDE]: JSON.stringify(postgres) },
  });
  process.on('exit', () => child.kill('SIGTERM'));
  const [code] = await once(child, 'exit');
  return code ?? 1;
}
