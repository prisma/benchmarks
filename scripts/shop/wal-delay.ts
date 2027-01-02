import { setTimeout } from 'node:timers/promises';
import { connectWhenReady } from '../database.ts';
import { quantile } from '../report.ts';
import { buildInContainer } from './container-build.ts';
import { MIN_WAL_WRITE_MS } from './postgres-settings.ts';

/** With the same Debian as PostgreSQL's image, because the library is loaded there. */
const GCC =
  'docker.io/library/gcc:14-trixie@sha256:5a07fd96b737548c7e4a006560bbec0b7b9ee49903d23b25d0241def7d372567';

/** Builds the library that makes each write of PostgreSQL's log take `MIN_WAL_WRITE_MS`, and returns its path. */
export const prepareWalDelay = (): Promise<string> =>
  buildInContainer({
    what: "the library that delays PostgreSQL's write-ahead log, which downloads a C compiler the first time",
    ...{ prefix: 'wal-delay', suffix: '.so', image: GCC, source: 'scripts/shop/wal-delay' },
    files: ['wal-delay.c'],
    command: (file) =>
      `gcc -O2 -Wall -Wextra -shared -fPIC -o ${file} /source/wal-delay.c`.split(' '),
  });

const COMMITS = 200;

/** The median ms of a small commit, while `connections` connections work at once and each sends its next one as soon as the last is done. */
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

/** Above this, something else slows the log down, too, or the delay itself is wrong. */
const LONGEST_COMMIT_MS = 2 * MIN_WAL_WRITE_MS;
const TRIES = 3;
/** A machine that is busy for some seconds must not cost a whole night. */
const SECONDS_BETWEEN_TRIES = 30;

/**
 * Returns how long a small commit takes, and throws if PostgreSQL doesn't wait as it should. Without the library, it
 * would run all the same, because Linux only warns if it can't load one. A single pause of the machine isn't in the
 * median, and if it stays busy for longer, there are two more tries.
 */
export async function requireWalDelay(
  library: string,
  measure: () => Promise<number>,
  secondsBetweenTries = SECONDS_BETWEEN_TRIES,
): Promise<number> {
  const measured: number[] = [];
  while (measured.length < TRIES) {
    if (measured.length > 0) await setTimeout(secondsBetweenTries * 1000);
    const ms = await measure();
    if (ms < MIN_WAL_WRITE_MS) {
      throw new Error(
        `Nothing was measured. We delay each write of PostgreSQL's write-ahead log to ${MIN_WAL_WRITE_MS} ms, as on a network disk, but the delay doesn't work: a small commit took only ${ms.toFixed(2)} ms. Linux has probably not loaded the library that adds it, ${library}. Run the command with pg_test_fsync in README.md with this file to see why. If the file is broken, delete it, and the next run builds it again.`,
      );
    }
    if (ms <= LONGEST_COMMIT_MS) return ms;
    measured.push(ms);
  }
  throw new Error(
    `Nothing was measured, because PostgreSQL's write-ahead log is too slow: a small commit took ${measured.map((ms) => ms.toFixed(2)).join(', ')} ms in ${TRIES} tries, and may take at most ${LONGEST_COMMIT_MS} ms. Look for what else keeps this machine busy, and start again. If nothing does, the delay itself is wrong: scripts/shop/postgres.ts sets it, and scripts/shop/wal-delay/wal-delay.c makes it.`,
  );
}
