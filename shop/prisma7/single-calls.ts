import type { SingleCalls } from '../caller.ts';
import type { PrismaClient } from './client/client.ts';

/** Calls that are only measured by themselves, without the web server. */
export const singleCallsOf = (prisma: PrismaClient): SingleCalls => ({
  customer: (id) => prisma.customer.findUnique({ where: { id } }),

  customers: (after, limit) =>
    prisma.customer.findMany({
      where: { id: { gt: after } },
      orderBy: { id: 'asc' },
      take: limit,
    }),

  // Prisma 7 loads all orders of these customers, and picks the latest of each in the app.
  latestOrderOfEach: (after) =>
    prisma.order.findMany({
      where: { customerId: { gt: after, lte: after + 50 } },
      orderBy: [{ customerId: 'asc' }, { id: 'desc' }],
      distinct: ['customerId'],
    }),

  createProduct: (product) => prisma.product.create({ data: product }),

  changePrice: (id, priceCents) => prisma.product.update({ where: { id }, data: { priceCents } }),

  storePriceLine: ({ sku, name, description, priceCents }) =>
    prisma.product.upsert({
      where: { sku },
      create: { sku, name, description, priceCents, stock: 0, attributes: {} },
      update: { name, priceCents },
    }),

  deleteProduct: (sku) => prisma.product.delete({ where: { sku } }),
});
