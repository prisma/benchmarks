import { serveCalls } from '../caller.ts';
import { callsOf, openDatabase } from './calls.ts';
import { moreCallsOf } from './more-calls.ts';
import { singleCallsOf } from './single-calls.ts';

await serveCalls((databaseUrl) => {
  const db = openDatabase(databaseUrl);
  return { ...callsOf(db), ...moreCallsOf(db), ...singleCallsOf(db) };
});
