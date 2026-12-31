import { serve } from '../server.ts';
import { openPreparedCalls } from './prepared-queries.ts';

await serve(openPreparedCalls);
