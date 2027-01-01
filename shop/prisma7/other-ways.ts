import { CATEGORY_PAGE_SIZE, type Calls, CheckoutRefused, newOrderOf } from '../server.ts';
import type { Order, PrismaClient } from './client/client.ts';

/** Faster ways to do three of the tasks in calls.ts. */
export const otherWaysOf = (prisma: PrismaClient) =>
  ({
    /**
     * The total of a category counts the links between products and categories, and doesn't read the products.
     * Only for a list without any other condition on the product. Otherwise, the total is wrong.
     */
    'links-counted': {
      async productsInCategory(categoryId, page) {
        const [products, total] = await Promise.all([
          prisma.product.findMany({
            where: { categories: { some: { categoryId } } },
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
          prisma.productCategory.count({ where: { categoryId } }),
        ]);
        return { products, total };
      },
    },

    /** The same number of statements for every cart: two creates instead of a nested one, and one update in SQL. */
    'fewer-calls': {
      checkout: (customerId, cartId) =>
        prisma.$transaction(async (tx) => {
          const cart = await tx.cart.findUnique({
            where: { id: cartId, customerId },
            include: {
              items: {
                orderBy: { productId: 'asc' },
                include: { product: { select: { priceCents: true } } },
              },
            },
          });
          if (cart === null || cart.items.length === 0) throw new CheckoutRefused();

          const { totalCents, items } = newOrderOf(cart.items);
          const order = await tx.order.create({ data: { customerId, totalCents } });
          await tx.orderItem.createMany({
            data: items.map((item) => ({ orderId: order.id, ...item })),
          });
          // Locks the products in the order of their ids, because two checkouts that lock the same ones in
          // different orders would wait for each other.
          // This is right only if a product can't stand in an order twice. Otherwise, it reduces the stock by just one
          // of its quantities, without an error.
          await tx.$executeRaw`
            update "Product" p set stock = p.stock - line.quantity
            from (
              select i."productId", i.quantity
              from "OrderItem" i join "Product" p on p.id = i."productId"
              where i."orderId" = ${order.id}
              order by p.id for no key update of p
            ) line
            where p.id = line."productId"`;
          // Only the lines that were bought. If one has changed meanwhile, or is gone, the checkout is refused.
          const { count } = await tx.cartItem.deleteMany({
            where: {
              cartId,
              OR: items.map(({ productId, quantity }) => ({ productId, quantity })),
            },
          });
          if (count < items.length) throw new CheckoutRefused();
          return order;
        }),
    },

    /** One statement locks the order and changes it, so it needs no transaction. */
    'one-statement': {
      async takeOrderToPack() {
        const [order] = await prisma.$queryRaw<Order[]>`
          update "Order" set status = 'packing'
          where id = (
            select id from "Order" where status = 'open' order by id limit 1 for update skip locked
          )
          returning *`;
        return order ?? null;
      },
    },
  }) satisfies Calls['otherWays'];
