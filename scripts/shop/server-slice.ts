import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { root } from '../builds.ts';
import { run, start } from '../processes.ts';
import { cgroupPathOf } from './usage.ts';

const SERVERS = 'shop-servers';
/** Within the other one. Only the servers that run at the same time are in it, so that its limit holds for no other. */
export const SERVERS_TOGETHER = `${SERVERS}-together`;

/**
 * Runs a command in a control group of its own. Both runtimes adapt their garbage collection to its
 * memory, and Linux counts the CPU time of all that runs in it. The command keeps its process id.
 */
export const withMemoryLimit = (memoryGb: number, slice = SERVERS): string[] => [
  // The slice lets nights/run.sh find what an earlier run left behind.
  ...['systemd-run', '--user', '--scope', '--quiet', '--collect', '--slice', slice],
  ...['--property', `MemoryMax=${memoryGb}G`, '--property', 'MemorySwapMax=0'],
];

export interface Slice {
  /** How often a limit of memory was reached in it, or in a control group within it, and nothing could be freed. */
  timesOutOfMemory(): number;
  /** The same for its own limit alone. */
  timesOverOwnLimit(): number;
  /** Without the files that Linux has read for its programs, because it gives those up before it ends a program. */
  memoryMb(): number;
}

/** The counts of a slice go away with its last program, so one that does nothing stays in it until this process ends. */
async function openSlice(name: string): Promise<Slice> {
  const { pid, ended, failure } = start(
    `What keeps ${name} open`,
    [],
    [...withMemoryLimit(1, name), 'sleep', 'infinity'],
  );
  let how: string | undefined;
  ended.then((end) => {
    how = end ?? 'ended';
  });
  let own = '';
  for (let tries = 0; !own.includes(`${name}.slice`); tries++) {
    if (how !== undefined || pid === undefined || tries > 500) {
      throw failure(how ?? 'did not start in time');
    }
    await setTimeout(20);
    own = how === undefined ? cgroupPathOf(pid) : '';
  }
  const folder = dirname(own);
  const count = (file: string) => () =>
    Number(/^oom (\d+)$/m.exec(readFileSync(`${folder}/${file}`, 'utf8'))?.[1]);
  return {
    timesOutOfMemory: count('memory.events'),
    timesOverOwnLimit: count('memory.events.local'),
    memoryMb() {
      const all = Number(readFileSync(`${folder}/memory.current`, 'utf8'));
      const files = readFileSync(`${folder}/memory.stat`, 'utf8').matchAll(
        /^(?:in)?active_file (\d+)$/gm,
      );
      return [...files].reduce((rest, [, bytes]) => rest - Number(bytes), all) / 1024 ** 2;
    },
  };
}

let servers: Promise<Slice> | undefined;
/** That of all servers with a limit. */
export function sliceOfServers(): Promise<Slice> {
  servers ??= openSlice(SERVERS);
  return servers;
}

export async function openSliceTogether(memoryGb: number): Promise<Slice> {
  const slice = await openSlice(SERVERS_TOGETHER);
  const limits = [`MemoryMax=${Math.round(memoryGb * 1024)}M`, 'MemorySwapMax=0'];
  const unit = `${SERVERS_TOGETHER}.slice`;
  await run(['systemctl', '--user', 'set-property', '--runtime', unit, ...limits], root);
  return slice;
}
