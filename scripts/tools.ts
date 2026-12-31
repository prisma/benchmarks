import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';

/** The cores this process may use, which in a container may not start at 0. */
export const allowedCores = readAllowedCores();

function readAllowedCores(): number[] {
  const status = existsSync('/proc/self/status') ? readFileSync('/proc/self/status', 'utf8') : '';
  const list =
    /^Cpus_allowed_list:\s*(\S+)$/m.exec(status)?.[1] ?? `0-${availableParallelism() - 1}`;
  return list.split(',').flatMap((range) => {
    const [first = 0, last = first] = range.split('-').map(Number);
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  });
}

const canPin = spawnSync('taskset', ['--version']).status === 0;

/** The command line that runs `command` on the given cores only, where the system has `taskset`. */
export function onCores(cores: number[], command: string[]): [string, string[]] {
  const [program = '', ...args] =
    canPin && cores.length > 0 ? ['taskset', '--cpu-list', cores.join(), ...command] : command;
  return [program, args];
}

export const pinning = canPin
  ? 'the measured server has one core, what sends the requests has the others, and PostgreSQL may use any'
  : 'NOT pinned to cores, because this system has no `taskset`, so expect more noise';

const [firstCore, ...otherCores] = allowedCores;
/** The core of the server that is being measured, and the cores for what sends it requests. */
export const serverCores = firstCore === undefined ? [] : [firstCore];
export const loadCores = otherCores;

export function requireCores(): void {
  if (otherCores.length === 0) {
    throw new Error('The benchmark needs two cores, and it may use only one.');
  }
}

/**
 * From 24.23.0 on, V8 throws away optimised code while a server waits for its turn, to save memory,
 * and compiles it again when the server is measured. A busy server doesn't meet this, so the measured
 * servers run without it. The README says what it costs a server with little traffic.
 */
export const SERVER_FLAGS = ['--no-memory-reducer'];

/** The version of Node or Bun that package.json names. */
export function pinnedVersion(runtime: 'node' | 'bun'): string {
  const manifest = readFileSync(join(import.meta.dirname, '../package.json'), 'utf8');
  const runtimes: { name: string; version: string }[] = JSON.parse(manifest).devEngines.runtime;
  const version = runtimes.find(({ name }) => name === runtime)?.version;
  if (version === undefined) throw new Error(`package.json names no version of ${runtime}`);
  return version;
}

/** Each version of Node may cost something else, so all numbers are from one. */
export function requireNode(running: string = process.versions.node): void {
  const version = pinnedVersion('node');
  if (running !== version) {
    throw new Error(
      `The benchmark measures with Node ${version}, and this is ${running}. Start it with pnpm 10, which downloads that version: pnpm compare`,
    );
  }
}

const MEASURING_PORT = 47467;

/** Listens on a fixed port until this process ends, because two runs would use the same cores. */
export async function requireOnlyRun(): Promise<void> {
  const server = createServer().listen(MEASURING_PORT, '127.0.0.1').unref();
  await once(server, 'listening').catch(() => {
    throw new Error(
      `Another run is measuring on this machine, or port ${MEASURING_PORT} is taken. Wait until it has finished.`,
    );
  });
}

export function shuffled<T>(items: readonly T[]): T[] {
  return items
    .map((item) => ({ item, position: Math.random() }))
    .sort((a, b) => a.position - b.position)
    .map(({ item }) => item);
}

/** Runs a command and exits, without waiting for a server or a database that may be frozen. */
export async function main(command: () => Promise<void>): Promise<void> {
  let code = 0;
  try {
    await command();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    code = 1;
  }
  for (const stream of [process.stdout, process.stderr]) {
    // The callback comes when everything before it is written, which a slow reader may delay.
    await new Promise((resolve) => stream.write('', resolve));
  }
  process.exit(code);
}
