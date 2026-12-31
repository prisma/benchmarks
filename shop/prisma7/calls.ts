import { PrismaPg } from '@prisma/adapter-pg';
import { type Calls, databaseUrl, EmptyCart, orderOf } from '../server.ts';
import { PrismaClient } from './client/client.ts';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl, max: 10 }),
});

export const calls: Calls = {
  product: (id) => prisma.product.findUnique({ where: { id } }),

  session: (token) => prisma.session.findUnique({ where: { token } }),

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
        include: { items: { orderBy: { productId: 'asc' }, include: { product: true } } },
      });
      if (cart === null || cart.items.length === 0) throw new EmptyCart();

      const { totalCents, items } = orderOf(cart.items);
      const order = await tx.order.create({
        data: { customerId, totalCents, items: { create: items } },
      });
      for (const { productId, quantity } of items) {
        await tx.product.update({
          where: { id: productId },
          data: { stock: { decrement: quantity } },
        });
      }
      const { count } = await tx.cartItem.deleteMany({ where: { cartId } });
      if (count < items.length) throw new EmptyCart();
      return order;
    }),
};
