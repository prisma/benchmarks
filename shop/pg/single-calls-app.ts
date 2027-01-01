import { serveCalls } from '../caller.ts';
import { callsOf, openPool } from './calls.ts';
import { moreCallsOf } from './more-calls.ts';
import { singleCallsOf } from './single-calls.ts';

await serveCalls((databaseUrl) => {
  const pool = openPool(databaseUrl);
  return { ...callsOf(pool), ...moreCallsOf(pool), ...singleCallsOf(pool) };
});
