import { PrismaPg } from '@prisma/adapter-pg';
import { serve } from '../server.ts';
import { callsOf } from './calls.ts';
import { PrismaClient } from './client/client.ts';
import { moreCallsOf } from './more-calls.ts';
import { otherWaysOf } from './other-ways.ts';
import { slowWaysOf } from './slow-ways.ts';

await serve((connectionString) => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 10 }) });
  return {
    ...callsOf(prisma),
    ...moreCallsOf(prisma),
    otherWays: { ...otherWaysOf(prisma), ...slowWaysOf(prisma) },
  };
});
