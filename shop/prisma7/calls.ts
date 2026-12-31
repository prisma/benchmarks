import { PrismaPg } from '@prisma/adapter-pg';
import {
  CATEGORY_PAGE_SIZE,
  type Calls,
  CheckoutRefused,
  databaseUrl,
  newOrderOf,
} from '../server.ts';
import { PrismaClient } from './client/client.ts';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl, max: 10 }),
});

export const calls: Calls = {
  product: (id) =>
    prisma.product.findUnique({
      where: { id },
      include: {
        pictures: { orderBy: { position: 'asc' } },
        reviews: { orderBy: { id: 'desc' }, take: 5 },
      },
    }),

  async productsInCategory(id, page) {
    const where = { categories: { some: { categoryId: id } } };
    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * CATEGORY_PAGE_SIZE,
        take: CATEGORY_PAGE_SIZE,
        select: {
          id: true,
          name: true,
          priceCents: true,
          rating: true,
          reviewCount: true,
          pictures: { where: { position: 1 }, select: { url: true, alt: true } },
        },
      }),
      prisma.product.count({ where }),
    ]);
    return { products, total };
  },

  session: (token) => prisma.session.findUnique({ where: { token } }),

  async addToCart(cartId, productId) {
    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (product === null) return null;
    await prisma.cartItem.upsert({
      where: { cartId_productId: { cartId, productId } },
      create: { cartId, productId, quantity: 1 },
      update: { quantity: { increment: 1 } },
    });
    return prisma.cartItem.findMany({
      where: { cartId },
      orderBy: { productId: 'asc' },
      include: { product: { select: { name: true, priceCents: true } } },
    });
  },

  async myOrders(customerId) {
    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where: { customerId },
        orderBy: { id: 'desc' },
        take: 10,
        include: {
          items: {
            orderBy: { id: 'asc' },
            select: {
              productId: true,
              quantity: true,
              priceCents: true,
              product: { select: { name: true } },
            },
          },
        },
      }),
      prisma.order.count({ where: { customerId } }),
    ]);
    return { orders, total };
  },

  customerList: (after) =>
    prisma.customer.findMany({
      where: { id: { gt: after } },
      orderBy: { id: 'asc' },
      take: 50,
      include: { orders: { orderBy: { id: 'desc' }, take: 3 } },
    }),

  checkout: (customerId, cartId) =>
    prisma.$transaction(async (tx) => {
      const cart = await tx.cart.findUnique({
        where: { id: cartId, customerId },
        // In this order, because two checkouts that change the same products in different orders
        // would wait for each other.
        include: {
          items: {
            orderBy: { productId: 'asc' },
            include: { product: { select: { priceCents: true } } },
          },
        },
      });
      if (cart === null || cart.items.length === 0) throw new CheckoutRefused();

      const { totalCents, items } = newOrderOf(cart.items);
      const order = await tx.order.create({
        data: { customerId, totalCents, items: { create: items } },
      });
      for (const { productId, quantity } of items) {
        await tx.product.update({
          where: { id: productId },
          data: { stock: { decrement: quantity } },
        });
      }
      // Deletes only the lines that were bought, so that one added meanwhile stays in the cart. If a
      // quantity has changed, or another checkout has emptied the cart, fewer lines match, and the
      // error rolls the transaction back.
      const { count } = await tx.cartItem.deleteMany({
        where: { cartId, OR: items.map(({ productId, quantity }) => ({ productId, quantity })) },
      });
      if (count < items.length) throw new CheckoutRefused();
      return order;
    }),

  // Prisma 7 has no sum inside `include`, so a second query groups the orders of these customers.
  async customersWithSpending(after) {
    const customers = await prisma.customer.findMany({
      where: { id: { gt: after } },
      orderBy: { id: 'asc' },
      take: 50,
    });
    const totals = await prisma.order.groupBy({
      by: ['customerId'],
      where: { customerId: { in: customers.map(({ id }) => id) } },
      _count: true,
      _sum: { totalCents: true },
    });
    const totalOf = new Map(totals.map((total) => [total.customerId, total]));
    return customers.map((customer) => {
      const total = totalOf.get(customer.id);
      return {
        ...customer,
        orders: { count: total?._count ?? 0, cents: total?._sum.totalCents ?? 0 },
      };
    });
  },

  takeOrderToPack: () =>
    prisma.$transaction(async (tx) => {
      // Prisma 7 has no call for a row lock.
      const [next] = await tx.$queryRaw<{ id: number }[]>`
        select id from "Order" where status = 'open' order by id limit 1 for update skip locked`;
      if (next === undefined) return null;
      return tx.order.update({ where: { id: next.id }, data: { status: 'packing' } });
    }),

  allOrders: (before) =>
    prisma.order.findMany({
      orderBy: { id: 'desc' },
      take: 20,
      ...(before !== undefined && { cursor: { id: before }, skip: 1 }),
      include: { customer: { select: { name: true, email: true } } },
    }),

  orderWithTrackingNumber: (trackingNumber) =>
    prisma.order.findFirst({ where: { trackingNumber } }),
};
