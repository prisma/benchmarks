/** How PostgreSQL runs while it is measured. The results name these settings, and nights/reader.ts refuses any others. */
export const POSTGRES_SETTINGS = {
  shared_buffers: '1GB',
  max_wal_size: '2GB',
  checkpoint_timeout: '1h',
  // It would run at another moment for each tool. steps.ts vacuums before each step instead.
  autovacuum: 'off',
  // Notes the time of each statement, but only in the step that asks for it (see steps.ts).
  shared_preload_libraries: 'pg_stat_statements',
  'pg_stat_statements.track_planning': 'on',
};

/**
 * How long each write of the write-ahead log takes at least. PostgreSQL's files are in memory, so a commit would hardly
 * have to wait, while the databases of users wait for a disk. In published tests of December 2026, one
 * small write took 0.96 and 0.91 ms on Amazon's standard network disk (gp3, in one zone). A commit that finds another
 * write under way waits for the rest of that one, too, so it can take about twice as long
 * (see projects/benchmarks-page/architecture.md). If you change this, the nights
 * before no longer count towards any median, and `noteOnMaximum` in wal-notes.ts has to change, too: its words "about as
 * long as on Amazon's standard network disk" are true of 1 ms.
 */
export const MIN_WAL_WRITE_MS = 1;
