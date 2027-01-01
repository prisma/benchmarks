import { serve } from '../server.ts';
import { callsOf, openPool } from './calls.ts';
import { moreCallsOf } from './more-calls.ts';
import { otherWaysOf } from './other-ways.ts';
import { slowWaysOf } from './slow-ways.ts';

await serve((databaseUrl) => {
  const pool = openPool(databaseUrl);
  return {
    ...callsOf(pool),
    ...moreCallsOf(pool),
    otherWays: { ...otherWaysOf(pool), ...slowWaysOf(pool) },
  };
});
