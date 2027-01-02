import { existsSync, readFileSync } from 'node:fs';

/** The folder in which Linux counts what a process, and all that it starts, uses. */
export function cgroupPathOf(pid: number): string {
  const path = /^0::(.*)$/m.exec(readFileSync(`/proc/${pid}/cgroup`, 'utf8'))?.[1];
  if (path === undefined) throw new Error('The measurement needs a Linux with cgroups v2.');
  return `/sys/fs/cgroup${path}`;
}

export const isRunning = (pid: number): boolean => existsSync(`/proc/${pid}`);

/** Returns a function that reads the CPU time in ms of the control group of a process. */
export function cpuReaderOf(pid: number): () => number {
  const file = `${cgroupPathOf(pid)}/cpu.stat`;
  return () => Number(/^usage_usec (\d+)$/m.exec(readFileSync(file, 'utf8'))?.[1]) / 1000;
}

/**
 * How long in ms this machine had work for its cores while its host used them for others, since it started.
 * Always 0 on a machine that isn't virtual.
 */
export function stolenMs(): number {
  const [, , , , , , , , stolen] = readFileSync('/proc/stat', 'utf8').split(/\s+/, 9);
  // In hundredths of a second.
  return Number(stolen) * 10;
}

/** How long in ms a core has worked since the machine started, whatever for. */
export function coreBusyMs(core: number): number {
  const line = new RegExp(`^cpu${core} (.*)$`, 'm').exec(readFileSync('/proc/stat', 'utf8'))?.[1];
  const [user, nice, system, , , interrupts, softInterrupts] = (line ?? '').split(' ').map(Number);
  // In hundredths of a second.
  return (
    [user, nice, system, interrupts, softInterrupts].reduce<number>((a, b) => a + (b ?? NaN), 0) *
    10
  );
}

/** Nothing if the process is gone, or has just ended: Linux then still lists it for a moment, without its memory. */
const memoryFrom =
  (field: 'VmHWM' | 'VmRSS') =>
  (pid: number): number | undefined => {
    let status: string;
    try {
      status = readFileSync(`/proc/${pid}/status`, 'utf8');
    } catch {
      return undefined;
    }
    const kb = new RegExp(`^${field}:\\s*(\\d+) kB$`, 'm').exec(status)?.[1];
    return kb === undefined ? undefined : Number(kb) / 1024;
  };
/** The memory of a process in MB: its resident set. */
export const memoryOf = memoryFrom('VmRSS');
/** The most that it has had so far. */
export const highestMemoryOf = memoryFrom('VmHWM');
