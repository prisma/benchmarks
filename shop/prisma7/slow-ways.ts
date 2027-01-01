import { addUpByDay, type Calls, PaymentRefused } from '../server.ts';
import type { PrismaClient } from './client/client.ts';
import { placeOrder } from './more-calls.ts';

/** Ways to do some of the tasks in calls.ts that make an app slow. */
export const slowWaysOf = (prisma: PrismaClient) =>
  ({
    /** One query for the customers, and then one for the orders of each of them. */
    'queries-in-a-loop': {
      async customerList(after, limit) {
        const customers = await prisma.customer.findMany({
          where: { id: { gt: after } },
          orderBy: { id: 'asc' },
          take: limit,
        });
        const withOrders = [];
        for (const customer of customers) {
          const orders = await prisma.order.findMany({
            where: { customerId: customer.id },
            orderBy: { id: 'desc' },
            take: 3,
          });
          withOrders.push({ ...customer, orders });
        }
        return withOrders;
      },
    },

    /** All orders of each customer, and all products of a category. */
    'no-limit': {
      customerList: (after, limit) =>
        prisma.customer.findMany({
          where: { id: { gt: after } },
          orderBy: { id: 'asc' },
          take: limit,
          include: { orders: { orderBy: { id: 'desc' } } },
        }),

      async productsInCategory(categoryId) {
        const products = await prisma.product.findMany({
          where: { categories: { some: { categoryId } } },
          orderBy: { id: 'desc' },
          select: {
            id: true,
            name: true,
            priceCents: true,
            rating: true,
            reviewCount: true,
            pictures: { where: { position: 1 }, select: { url: true, alt: true } },
          },
        });
        return { products, total: products.length };
      },
    },

    /** The database reads the orders of all earlier pages, too. */
    offset: {
      allOrdersOnPage: (page) =>
        prisma.order.findMany({
          orderBy: { id: 'desc' },
          skip: (page - 1) * 20,
          take: 20,
          include: { customer: { select: { name: true, email: true } } },
        }),
    },

    /** One lookup for the customer of each order, all at the same time. */
    'concurrent-lookups': {
      async allOrders(before, limit) {
        const orders = await prisma.order.findMany({
          orderBy: { id: 'desc' },
          take: limit,
          ...(before !== undefined && { cursor: { id: before }, skip: 1 }),
        });
        return Promise.all(
          orders.map(async (order) => ({
            ...order,
            customer: await prisma.customer.findUnique({
              where: { id: order.customerId },
              select: { name: true, email: true },
            }),
          })),
        );
      },
    },

    /** One create for each product. */
    'creates-in-a-loop': {
      async addProducts(products) {
        for (const product of products) {
          await prisma.product.create({ data: product });
        }
        return products.length;
      },
    },

    /** Reads all orders of these days, and adds them up in the app. */
    'adding-up-in-the-app': {
      async salesByDay(from, until) {
        const orders = await prisma.order.findMany({
          where: { placedAt: { gte: from, lt: until } },
          select: { placedAt: true, totalCents: true },
        });
        return addUpByDay(orders);
      },
    },

    /** The transaction stays open, and keeps its connection, until the payment service has answered. */
    'payment-in-the-transaction': {
      checkoutWithPayment: (customerId, cartId, pay) =>
        prisma.$transaction(async (tx) => {
          const { order } = await placeOrder(tx, customerId, cartId, 'open');
          if (!(await pay(order.totalCents))) throw new PaymentRefused();
          return order;
        }),
    },
  }) satisfies Calls['otherWays'];
