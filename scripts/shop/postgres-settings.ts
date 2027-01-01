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
