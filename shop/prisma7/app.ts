import { PrismaPg } from '@prisma/adapter-pg';
import { serve } from '../server.ts';
import { callsOf } from './calls.ts';
import { PrismaClient } from './client/client.ts';

await serve((connectionString) =>
  callsOf(new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 10 }) })),
);
