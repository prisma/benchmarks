import { serve } from '../server.ts';
import { callsOf, openDatabase } from './calls.ts';
import { otherWaysOf } from './other-ways.ts';

await serve((databaseUrl) => {
  const db = openDatabase(databaseUrl);
  return { ...callsOf(db), otherWays: otherWaysOf(db) };
});
