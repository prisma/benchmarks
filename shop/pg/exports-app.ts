import { serve } from '../server.ts';
import { callsOf, openPool } from './calls.ts';
import { exportsOf } from './exports.ts';

await serve((databaseUrl) => {
  const pool = openPool(databaseUrl);
  return { ...callsOf(pool), otherWays: exportsOf(pool) };
});
