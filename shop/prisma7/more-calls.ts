import {
  CheckoutRefused,
  type DayOfSales,
  type MoreCalls,
  newOrderOf,
  PaymentRefused,
} from '../server.ts';
import type { Prisma, PrismaClient } from './client/client.ts';

/** Creates the order of a cart, takes its products out of the stock, and empties the cart. */
export async function placeOrder(
  tx: Prisma.TransactionClient,
  customerId: number,
  cartId: number,
  status: 'unpaid' | 'open',
) {
  const cart = await tx.cart.findUnique({
    where: { id: cartId, customerId },
    include: {
      items: {
        // In this order, because two checkouts that change the same products in different orders would wait for
        // each other.
        orderBy: { productId: 'asc' },
        include: { product: { select: { priceCents: true } } },
      },
    },
  });
  if (cart === null || cart.items.length === 0) throw new CheckoutRefused();
  const { totalCents, items } = newOrderOf(cart.items);
  const order = await tx.order.create({
    data: { customerId, status, totalCents, items: { create: items } },
  });
  for (const { productId, quantity } of items) {
    await tx.product.updateMany({
      where: { id: productId },
      data: { stock: { decrement: quantity } },
    });
  }
  // Only the lines that were bought. If one has changed meanwhile, or is gone, the checkout is refused.
  const { count } = await tx.cartItem.deleteMany({
    where: { cartId, OR: items.map(({ productId, quantity }) => ({ productId, quantity })) },
  });
  if (count < items.length) throw new CheckoutRefused();
  return { order, items };
}

/** The tasks that the shop has only for a pattern that makes an app slow. */
export const moreCallsOf = (prisma: PrismaClient): MoreCalls => ({
  async addProducts(products) {
    const { count } = await prisma.product.createMany({ data: [...products] });
    return count;
  },

  async loadPriceList(lines) {
    const loaded = await prisma.$transaction(
      lines.map(({ sku, name, description, priceCents }) =>
        prisma.product.upsert({
          where: { sku },
          create: { sku, name, description, priceCents, stock: 0, attributes: {} },
          update: { name, priceCents },
        }),
      ),
    );
    return loaded.length;
  },

  importCustomer: ({ orders, ...customer }) =>
    prisma.customer.create({
      data: {
        ...customer,
        orders: {
          create: orders.map(({ items, ...order }) => ({
            ...order,
            items: { create: [...items] },
          })),
        },
      },
    }),

  /** Prisma can't group by a part of a column, so this takes SQL. */
  salesByDay: (from, until) => prisma.$queryRaw<DayOfSales[]>`
    select to_char("placedAt" at time zone 'UTC', 'YYYY-MM-DD') "day",
      count(*)::int "count", sum("totalCents")::int "salesCents"
    from "Order" where "placedAt" >= ${from} and "placedAt" < ${until}
    group by "day" order by "day"`,

  /**
   * Reserves the products, then asks for the payment, and then confirms or cancels the order. So no connection waits
   * for the payment service, and nobody pays for what is sold out. A real app also has to cancel the orders that
   * stay unpaid because it stopped in between.
   */
  async checkoutWithPayment(customerId, cartId, pay) {
    const { order, items } = await prisma.$transaction((tx) =>
      placeOrder(tx, customerId, cartId, 'unpaid'),
    );
    if (!(await pay(order.totalCents))) {
      await prisma.$transaction(async (tx) => {
        const { count } = await tx.order.updateMany({
          where: { id: order.id, status: 'unpaid' },
          data: { status: 'cancelled' },
        });
        if (count === 0) return;
        for (const { productId, quantity } of items) {
          await tx.product.updateMany({
            where: { id: productId },
            data: { stock: { increment: quantity } },
          });
        }
      });
      throw new PaymentRefused();
    }
    return prisma.order.update({
      where: { id: order.id, status: 'unpaid' },
      data: { status: 'open' },
    });
  },
});
