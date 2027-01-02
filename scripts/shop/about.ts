import { cpus, release, totalmem, type } from 'node:os';
import { commitAt, root } from '../builds.ts';
import type { Client } from './clients.ts';
import { POSTGRES_SETTINGS } from './postgres-settings.ts';
import { foreignText, type Run, toolNameOf } from './results.ts';

/** The machine, the settings and so on of a run that begins now. The clients are in the order in which they have their turns. */
export async function aboutRun(
  clients: readonly Client[],
  databaseContainer: Run['databaseContainer'],
  /** Left out by a run that only counts queries, and so times nothing. */
  measuredCommitMs?: number,
): Promise<Omit<Run, 'format' | 'measurements' | 'sqlTexts'>> {
  const start = new Date().toISOString();
  return {
    id: start.replace(/[:.]/g, '-'),
    start,
    benchmarkCommit: await commitAt(root),
    machine: {
      processor: foreignText(cpus()[0]?.model ?? 'unknown'),
      cores: cpus().length,
      memoryGb: Math.round(totalmem() / 2 ** 30),
      system: foreignText(`${type()} ${release()}`),
    },
    databaseSettings: POSTGRES_SETTINGS,
    databaseContainer,
    ...(measuredCommitMs !== undefined && { measuredCommitMs }),
    clientOrder: clients.map(({ name }) => name),
    packages: Object.fromEntries(clients.map(({ tool }) => [toolNameOf(tool), tool.packages])),
  };
}
