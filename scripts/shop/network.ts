import { spawnSync } from 'node:child_process';
import { readlinkSync } from 'node:fs';
import type pg from 'pg';
import { inspectPostgres } from '../container.ts';
import { quantile } from '../report.ts';

/** The network of PostgreSQL's container, to which Linux can add a delay. */
export interface Network {
  /** The host and port that lead to PostgreSQL through the delay, if it isn't the published port. */
  readonly address: string | undefined;
  /** Changes the time that a packet takes to PostgreSQL and back. */
  setRoundTrip(ms: number): void;
}

/** Whether a user without administrator rights runs the container, so that its network belongs to them. */
function isRootless(pid: number): boolean {
  try {
    return readlinkSync(`/proc/${pid}/ns/user`) !== readlinkSync('/proc/self/ns/user');
  } catch {
    return false;
  }
}

export function networkOf(pid: number): Network {
  const ownNetwork = isRootless(pid);
  // Without administrator rights, connections reach PostgreSQL over the loopback of the container, where
  // packets of both directions wait, so each waits for half the time. With them, they come over a bridge,
  // on which only PostgreSQL's answers wait.
  const { device, directions, enter } = ownNetwork
    ? { device: 'lo', directions: 2, enter: ['nsenter', '--preserve-credentials', '--user'] }
    : { device: 'eth0', directions: 1, enter: ['sudo', 'nsenter'] };
  const bridgeAddress = '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}';
  return {
    address: ownNetwork ? undefined : `${inspectPostgres(bridgeAddress)}:5432`,
    setRoundTrip(ms) {
      const [program = '', ...args] = [
        ...enter,
        ...['--net', '--target', String(pid)],
        ...['tc', 'qdisc', 'replace', 'dev', device, 'root', 'netem'],
        ...['delay', `${(ms * 1000) / directions}us`, 'limit', '100000'],
      ];
      // Lets `sudo` ask for a password.
      const { status, error } = spawnSync(program, args, { stdio: 'inherit' });
      if (status !== 0) {
        throw new Error(
          `Could not delay the network of the database with ${program}${error ? `: ${error.message}` : ''}. The measurement needs that, and with it the programs nsenter and tc, and a module of the Linux kernel, which "sudo modprobe sch_netem" loads.`,
        );
      }
    },
  };
}

/** The median time in ms of the smallest query. Up to 0.3 ms of it are PostgreSQL's and ours, and the rest is the network. */
export async function measureRoundTrip(database: pg.Client): Promise<number> {
  const times: number[] = [];
  for (let i = 0; i < 50; i++) {
    const start = performance.now();
    await database.query('select 1');
    times.push(performance.now() - start);
  }
  return quantile(times, 0.5);
}
