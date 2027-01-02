import { connectWhenReady } from '../database.ts';
import { quantile } from '../report.ts';
import { buildInContainer } from './container-build.ts';
import { LOG_WRITE_MS } from './postgres-settings.ts';

/** With the same Debian as PostgreSQL's image, because the library is loaded there. */
const GCC =
  'docker.io/library/gcc:14-trixie@sha256:5a07fd96b737548c7e4a006560bbec0b7b9ee49903d23b25d0241def7d372567';

/** Builds the library that makes each write of PostgreSQL's log take `LOG_WRITE_MS`, and returns its path. */
export const prepareSlowLog = (): Promise<string> =>
  buildInContainer({
    what: "the library that slows PostgreSQL's log down, which downloads a C compiler the first time",
    ...{ name: ['slow-log', '.so'], image: GCC, source: 'scripts/shop/slow-log' },
    files: ['slow-log.c'],
    command: (file) =>
      `gcc -O2 -Wall -Wextra -shared -fPIC -o ${file} /source/slow-log.c`.split(' '),
  });

const COMMITS = 200;

/** The median ms of a small commit, if so many connections send one after the other without a break. */
export async function measureCommit(url: string, connections = 1): Promise<number> {
  const all = await Promise.all(Array.from({ length: connections }, () => connectWhenReady(url)));
  try {
    const times = await Promise.all(
      all.map(async (database) => {
        const own: number[] = [];
        for (let i = 0; i < COMMITS; i++) {
          const start = performance.now();
          // Writes to the log and commits, without a table and without leaving a row behind.
          await database.query("select pg_logical_emit_message(true, '', '')");
          own.push(performance.now() - start);
        }
        return own;
      }),
    );
    return quantile(times.flat(), 0.5);
  } finally {
    await Promise.all(all.map((database) => database.end()));
  }
}

/** Above this, something else than the library slows the log down, or the library itself is wrong. */
const LONGEST_COMMIT_MS = 2 * LOG_WRITE_MS;
const TRIES = 3;

/**
 * Returns how long a small commit takes, and throws if PostgreSQL doesn't wait as it should. Without the library, it
 * would run all the same, because Linux only warns if it can't load one. A short pause of the machine changes nothing:
 * it isn't in the median, and a longer one is over at the next try.
 */
export async function requireSlowLog(measure: () => Promise<number>): Promise<number> {
  const measured: number[] = [];
  while (measured.length < TRIES) {
    const ms = await measure();
    if (ms < LOG_WRITE_MS) {
      throw new Error(
        `Nothing was measured, because PostgreSQL's write-ahead log isn't slow: a small commit takes ${ms.toFixed(2)} ms, and has to take at least ${LOG_WRITE_MS} ms. So the library .builds/slow-log-….so has no effect. The check with pg_test_fsync in README.md shows whether Linux can load it, and if not, why. If the file is broken, delete it, and the next run builds it again.`,
      );
    }
    if (ms <= LONGEST_COMMIT_MS) return ms;
    measured.push(ms);
  }
  throw new Error(
    `Nothing was measured, because PostgreSQL's write-ahead log is too slow: a small commit takes ${measured.map((ms) => ms.toFixed(2)).join(', ')} ms in ${TRIES} tries, and may take at most ${LONGEST_COMMIT_MS} ms. Look for what else keeps this machine busy, and start again. If nothing does, LOG_WRITE_MS and the unit of LOG_WRITE_US in scripts/shop/postgres.ts may be wrong.`,
  );
}
