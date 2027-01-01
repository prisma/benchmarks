import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  containerOfPostgres,
  inspectPostgres,
  isEngineRootless,
  startPostgres,
} from '../container.ts';
import { POSTGRES_SETTINGS } from './database.ts';
import type { Run } from './results.ts';

/** The container of PostgreSQL that is used for measuring, and how to reach it. */
export interface MeasuredPostgres {
  readonly url: string;
  readonly pid: number;
  /** Whether only programs in the container's own network reach it, so that the measurement has to run there. */
  readonly isIsolated: boolean;
  readonly databaseContainer: Run['databaseContainer'];
}

/** Set by `rerunInNetworkOf` for the process that it starts, and by nobody else. */
const VARIABLE = 'SHOP_INTERNAL_POSTGRES';

/**
 * The PostgreSQL that the parent process started, if `rerunInNetworkOf` started this one, and otherwise
 * `undefined`. This process then ends with its parent, which holds the lock against a second run.
 */
export function postgresFromParent(): MeasuredPostgres | undefined {
  const told = process.env[VARIABLE];
  if (told === undefined) return undefined;
  process.on('disconnect', () => {
    console.error('The process that started PostgreSQL is gone, so this one ends, too.');
    process.exit(1);
  });
  // Listening alone would keep this process alive.
  process.channel?.unref();
  return JSON.parse(told);
}

/**
 * Starts PostgreSQL with its files in memory, on the given cores. Without administrator rights, connections
 * from outside would go through a program of Podman's that slows them down. So the container then has a network
 * without any way in or out, and whatever talks to PostgreSQL has to run inside (see `rerunInNetworkOf`).
 */
export function startMeasuredPostgres(cores: number[]): MeasuredPostgres {
  const isIsolated = isEngineRootless();
  const settings = Object.entries(POSTGRES_SETTINGS).flatMap((each) => ['-c', each.join('=')]);
  startPostgres({
    isPublished: !isIsolated,
    runOptions: [
      ...['--tmpfs', '/var/lib/postgresql:rw,size=4g', '--entrypoint', 'taskset'],
      ...(isIsolated ? ['--network', 'none'] : []),
    ],
    command: ['--cpu-list', cores.join(), 'docker-entrypoint.sh', 'postgres', ...settings],
  });
  const bridgeAddress = '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}';
  const host = isIsolated ? '127.0.0.1' : inspectPostgres(bridgeAddress);
  return {
    url: `postgresql://postgres@${host}:5432/postgres`,
    pid: Number(inspectPostgres('{{.State.Pid}}')),
    isIsolated,
    databaseContainer: containerOfPostgres(),
  };
}

/** Runs the command of this process again in the network of PostgreSQL's container, and returns its exit code. */
export async function rerunInNetworkOf(postgres: MeasuredPostgres): Promise<number> {
  const enter = ['--preserve-credentials', '--user', '--net', '--target', String(postgres.pid)];
  const command = [process.execPath, ...process.execArgv, ...process.argv.slice(1)];
  const child = spawn('nsenter', [...enter, ...command], {
    // Through the last one, it notices when this process is gone.
    stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
    env: { ...process.env, [VARIABLE]: JSON.stringify(postgres) },
  });
  process.on('exit', () => child.kill('SIGTERM'));
  const [code, signal] = await once(child, 'exit');
  if (signal !== null) console.error(`The process that measures was ended by ${signal}.`);
  return code ?? 1;
}
