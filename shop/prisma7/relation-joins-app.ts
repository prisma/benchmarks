import { PrismaPg } from '@prisma/adapter-pg';
import { serve } from '../server.ts';
import { callsOf } from './calls.ts';
// Generated from the same schema with `previewFeatures = ["relationJoins"]`. With that, Prisma 7 loads related
// records in one statement unless a call says otherwise, so the calls are the same.
import { PrismaClient } from './client-relation-joins/client.ts';

/** To TypeScript, two generated clients are never the same, not even where all their models are. */
type PlainClient = Parameters<typeof callsOf>[0];

await serve((connectionString) => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 10 }) });
  return callsOf(prisma as unknown as PlainClient);
});
