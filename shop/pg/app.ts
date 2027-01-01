import { serve } from '../server.ts';
import { callsOf, openPool } from './calls.ts';
import { otherWaysOf } from './other-ways.ts';

await serve((databaseUrl) => {
  const pool = openPool(databaseUrl);
  return { ...callsOf(pool), otherWays: otherWaysOf(pool) };
});
