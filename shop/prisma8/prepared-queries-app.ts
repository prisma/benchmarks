import { serve } from '../server.ts';
import { preparedCallsOf } from './prepared-queries.ts';

await serve(preparedCallsOf);
