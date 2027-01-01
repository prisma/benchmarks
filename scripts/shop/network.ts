import { spawnSync } from 'node:child_process';
import type pg from 'pg';
import { quantile } from '../report.ts';
import type { MeasuredPostgres } from './postgres.ts';

/** The network of PostgreSQL's container, to which Linux can add a delay. */
export interface Network {
  /** Changes the time that a packet takes to PostgreSQL and back. */
  setRoundTrip(ms: number): void;
}

/**
 * In the container's network, the requests to the web servers go over the same device as those to PostgreSQL.
 * So these rules lead only the packets from and to PostgreSQL's port to the band that gets the delay.
 */
const SEPARATE_POSTGRES = [
  'qdisc replace dev lo root handle 1: prio bands 2 priomap 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  ...['sport', 'dport'].map(
    (port) =>
      `filter add dev lo parent 1: protocol ip prio 1 u32 match ip protocol 6 0xff match ip ${port} 5432 0xffff flowid 1:2`,
  ),
];

export function prepareNetwork({ pid, isIsolated }: MeasuredPostgres): Network {
  const tc = (command: string) => {
    const enter = isIsolated ? [] : ['sudo', 'nsenter', '--net', '--target', String(pid)];
    const [program = '', ...args] = [...enter, 'tc', ...command.split(' ')];
    // Lets `sudo` ask for a password.
    const { status, error } = spawnSync(program, args, { stdio: 'inherit' });
    if (status !== 0) {
      throw new Error(
        error
          ? `The measurement delays the connections to PostgreSQL, and needs the program ${program} for that, which could not be started: ${error.message}`
          : `The measurement delays the connections to PostgreSQL, and this command for it failed: ${[program, ...args].join(' ')}\nIts own message is above. If it does not know a qdisc or a filter, this loads the modules of the Linux kernel: sudo modprobe --all sch_netem sch_prio cls_u32`,
      );
    }
  };
  if (isIsolated) for (const command of SEPARATE_POSTGRES) tc(command);
  // In the container's network, the packets to and from PostgreSQL wait, so each waits for half the time.
  // Otherwise the connections come over a bridge, where only PostgreSQL's answers wait, for all of it.
  const { place, directions } = isIsolated
    ? { place: 'dev lo parent 1:2 handle 20:', directions: 2 }
    : { place: 'dev eth0 root', directions: 1 };
  return {
    setRoundTrip: (ms) =>
      tc(`qdisc replace ${place} netem delay ${(ms * 1000) / directions}us limit 100000`),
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
