import { PrismaPg } from '@prisma/adapter-pg';
import { serveCalls } from '../caller.ts';
import { callsOf } from './calls.ts';
import { PrismaClient } from './client/client.ts';
import { moreCallsOf } from './more-calls.ts';
import { singleCallsOf } from './single-calls.ts';

await serveCalls((connectionString) => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 10 }) });
  return { ...callsOf(prisma), ...moreCallsOf(prisma), ...singleCallsOf(prisma) };
});
