import { serve } from '../server.ts';
import { namedCallsOf } from './named-statements.ts';

await serve(namedCallsOf);
