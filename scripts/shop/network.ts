import { spawnSync } from 'node:child_process';
import type pg from 'pg';
import { quantile } from '../report.ts';
import type { MeasuredPostgres } from './postgres.ts';

/** The network of PostgreSQL's container, to which Linux can add a delay. */
export interface Network {
  /** Changes the time that a packet takes to PostgreSQL and back. */
  setRoundTrip(ms: number): void;
}

/** The delay is only for the port of PostgreSQL, because the requests to the servers go over the same device. */
const DELAY_ONLY_POSTGRES = [
  'qdisc replace dev lo root handle 1: prio bands 2 priomap 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  ...['sport', 'dport'].map(
    (port) =>
      `filter add dev lo parent 1: protocol ip prio 1 u32 match ip protocol 6 0xff match ip ${port} 5432 0xffff flowid 1:2`,
  ),
];

export function networkOf({ pid, isInside }: MeasuredPostgres): Network {
  const tc = (command: string) => {
    const enter = isInside ? [] : ['sudo', 'nsenter', '--net', '--target', String(pid)];
    const [program = '', ...args] = [...enter, 'tc', ...command.split(' ')];
    // Lets `sudo` ask for a password.
    const { status, error } = spawnSync(program, args, { stdio: 'inherit' });
    if (status !== 0) {
      throw new Error(
        `Could not delay the network of the database with ${program}${error ? `: ${error.message}` : ''}. The measurement needs that, and with it the programs nsenter and tc, and a module of the Linux kernel, which "sudo modprobe sch_netem" loads.`,
      );
    }
  };
  if (isInside) for (const command of DELAY_ONLY_POSTGRES) tc(command);
  // Inside, the packets of both directions wait, so each waits for half the time. Otherwise they come over a
  // bridge, on which only PostgreSQL's answers wait.
  const { place, directions } = isInside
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
