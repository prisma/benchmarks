import { serve } from '../server.ts';
import { callsOf } from './calls.ts';

await serve(callsOf);
