/** What an answer takes from elsewhere than the nights: the measured code, the SQL that was read, and dates of builds. */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../../builds.ts';
import { sqlIdOf } from '../results.ts';

export interface Sources {
  /** A file of this repository as it was at a commit. Nothing if the commit isn't in our history. */
  fileAt(commit: string, file: string): string | undefined;
  /** The SQL that somebody has read, by its id. */
  readonly sql: ReadonlyMap<string, string>;
  /** When a commit of prisma/orm was made, such as `2026-12-31`. */
  readonly builtOn: ReadonlyMap<string, string>;
}

const git = (...args: string[]) =>
  spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 26 });

/**
 * The commit comes from a results file. GitHub also finds commits of forks under our repository, so only the history
 * of the branch that is checked out counts.
 */
export function gitFiles(): Sources['fileAt'] {
  const known = new Map<string, string | undefined>();
  const isOurs = (commit: string) =>
    /^[0-9a-f]{40}$/.test(commit) &&
    git('merge-base', '--is-ancestor', commit, 'HEAD').status === 0;
  return (commit, file) => {
    const key = `${commit}:${file}`;
    if (!known.has(key)) {
      const shown = isOurs(commit) ? git('show', key) : undefined;
      known.set(key, shown?.status === 0 ? shown.stdout : undefined);
    }
    return known.get(key);
  };
}

/** Whoever has read a statement puts a copy here, named by its id. */
export const READ_SQL = join(root, 'scripts/shop/site/read-sql');

export function readSql(folder = READ_SQL): Map<string, string> {
  const files = existsSync(folder) ? readdirSync(folder) : [];
  return new Map(
    files.map((file) => {
      const sql = readFileSync(join(folder, file), 'utf8');
      if (`${sqlIdOf(sql)}.sql` !== file) {
        throw new Error(`${file} should be named ${sqlIdOf(sql)}.sql, by the text in it.`);
      }
      return [sqlIdOf(sql), sql];
    }),
  );
}

/** Without an answer from GitHub, the date is missing, and nothing else. */
export async function datesOfBuilds(commits: readonly string[]): Promise<Map<string, string>> {
  const found = await Promise.all(
    commits.map(async (commit) => {
      if (!/^[0-9a-f]{40}$/.test(commit)) return [];
      try {
        const response = await fetch(`https://api.github.com/repos/prisma/orm/commits/${commit}`, {
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) return [];
        const body = (await response.json()) as { commit?: { committer?: { date?: unknown } } };
        const date = String(body.commit?.committer?.date).slice(0, 10);
        return /^\d{4}-\d\d-\d\d$/.test(date) ? [[commit, date] as const] : [];
      } catch {
        return [];
      }
    }),
  );
  return new Map(found.flat());
}
