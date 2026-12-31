import { serve } from '../server.ts';
import { callsOf, openPool } from './calls.ts';

await serve((databaseUrl) => callsOf(openPool(databaseUrl)));
