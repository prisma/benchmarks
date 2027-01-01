import { cpus, release, totalmem, type } from 'node:os';
import { commitAt, root } from '../builds.ts';
import type { Client } from './clients.ts';
import { type FilledShops, POSTGRES_SETTINGS } from './database.ts';
import { type Run, toolNameOf } from './results.ts';

/** What holds for all of a run that begins now, with the clients in the order in which they have their turns. */
export async function aboutRun(
  clients: readonly Client[],
  { container }: FilledShops,
): Promise<Omit<Run, 'format' | 'measurements' | 'sqlTexts'>> {
  const start = new Date().toISOString();
  return {
    id: start.replace(/[:.]/g, '-'),
    start,
    benchmarkCommit: await commitAt(root),
    machine: {
      processor: cpus()[0]?.model ?? 'unknown',
      cores: cpus().length,
      memoryGb: Math.round(totalmem() / 2 ** 30),
      system: `${type()} ${release()}`,
    },
    databaseSettings: POSTGRES_SETTINGS,
    databaseContainer: container,
    clientOrder: clients.map(({ name }) => name),
    packages: Object.fromEntries(clients.map(({ tool }) => [toolNameOf(tool), tool.packages])),
  };
}
