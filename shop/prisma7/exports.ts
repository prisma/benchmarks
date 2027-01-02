import { EXPORT_PAGE_SIZE, type Exports } from '../server.ts';
import type { PrismaClient } from './client/client.ts';

/** The ways to read many rows. Each is the only one that its server does. */
export const exportsOf = (prisma: PrismaClient): Record<string, Exports> => ({
  'all-at-once': {
    async *orderItems(count) {
      yield* await prisma.orderItem.findMany({ orderBy: { id: 'asc' }, take: count });
    },
  },

  'page-by-page': {
    async *orderItems(count) {
      let last = 0;
      for (let left = count; left > 0; left -= EXPORT_PAGE_SIZE) {
        const items = await prisma.orderItem.findMany({
          where: { id: { gt: last } },
          orderBy: { id: 'asc' },
          take: Math.min(left, EXPORT_PAGE_SIZE),
        });
        yield* items;
        if (items.length < EXPORT_PAGE_SIZE) return;
        last = items.at(-1)?.id ?? last;
      }
    },
  },
});
