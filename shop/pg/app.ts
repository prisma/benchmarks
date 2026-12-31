import { serve } from '../server.ts';
import { callsOf, poolOf } from './calls.ts';

await serve((databaseUrl) => callsOf(poolOf(databaseUrl)));
