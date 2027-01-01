import { serve } from '../server.ts';
import { callsOf, openDatabase } from './calls.ts';
import { moreCallsOf } from './more-calls.ts';
import { otherWaysOf } from './other-ways.ts';
import { slowWaysOf } from './slow-ways.ts';

await serve((databaseUrl) => {
  const db = openDatabase(databaseUrl);
  return {
    ...callsOf(db),
    ...moreCallsOf(db),
    otherWays: { ...otherWaysOf(db), ...slowWaysOf(db) },
  };
});
