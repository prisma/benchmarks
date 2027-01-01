import { serve } from '../server.ts';
import { callsOf, openDatabase } from './calls.ts';
import { exportsOf } from './exports.ts';

/** In an app, the option is that of the whole client, so the server with it has no other client. */
const options = process.argv.includes('--cursor') ? { cursor: {} } : {};

await serve((databaseUrl) => {
  const db = openDatabase(databaseUrl, options);
  return { ...callsOf(db), otherWays: exportsOf(db) };
});
