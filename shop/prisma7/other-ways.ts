import { CATEGORY_PAGE_SIZE, type Calls, CheckoutRefused, newOrderOf } from '../server.ts';
import { type Order, Prisma, type PrismaClient } from './client/client.ts';

/** Faster ways to do some of the tasks in calls.ts and more-calls.ts. */
export const otherWaysOf = (prisma: PrismaClient) =>
  ({
    /** The id is known, so no read has to wait for another. It takes three connections at the same moment. */
    'three-reads-at-once': {
      async product(id) {
        const [product, pictures, reviews] = await Promise.all([
          prisma.product.findUnique({ where: { id } }),
          prisma.picture.findMany({ where: { productId: id }, orderBy: { position: 'asc' } }),
          prisma.review.findMany({ where: { productId: id }, orderBy: { id: 'desc' }, take: 5 }),
        ]);
        return product && { ...product, pictures, reviews };
      },
    },

    /**
     * Doesn't ask first whether the product exists, because the foreign key refuses one that doesn't. Not inside a
     * transaction: there, PostgreSQL refuses everything after the failed statement. A cart that doesn't exist would
     * give the same error, but this one comes from the session.
     */
    'no-lookup': {
      async addToCart(cartId, productId) {
        try {
          await prisma.cartItem.upsert({
            where: { cartId_productId: { cartId, productId } },
            create: { cartId, productId, quantity: 1 },
            update: { quantity: { increment: 1 } },
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
            return null;
          }
          throw error;
        }
        return prisma.cartItem.findMany({
          where: { cartId },
          orderBy: { productId: 'asc' },
          include: { product: { select: { name: true, priceCents: true } } },
        });
      },
    },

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

    /**
     * The latest orders of these customers in SQL, because one call with a limit loads all their orders into the app.
     * If customers have many, it needs an index on customer and order id.
     */
    'orders-in-raw-SQL': {
      async customerList(after, limit) {
        const customers = await prisma.customer.findMany({
          where: { id: { gt: after } },
          orderBy: { id: 'asc' },
          take: limit,
        });
        const orders = await prisma.$queryRaw<Order[]>`
          select o.* from unnest(${customers.map(({ id }) => id)}::int[]) as c(id)
          cross join lateral (
            select * from "Order" where "customerId" = c.id order by id desc limit 3
          ) o
          order by o.id desc`;
        return customers.map((customer) => ({
          ...customer,
          orders: orders.filter(({ customerId }) => customerId === customer.id),
        }));
      },
    },

    /**
     * The whole price list in one SQL statement. It fails if a SKU stands in the list twice. And it skips what Prisma
     * fills in by itself, such as `@updatedAt`, so such a column has to stand in the SQL, too.
     */
    'one-SQL-statement': {
      async loadPriceList(lines) {
        return prisma.$executeRaw`
          insert into "Product" (sku, name, description, "priceCents", stock, attributes)
          select sku, name, description, "priceCents", 0, '{}'
          from jsonb_to_recordset(${JSON.stringify(lines)}::jsonb)
            as line (sku text, name text, description text, "priceCents" integer)
          on conflict (sku) do update set name = excluded.name, "priceCents" = excluded."priceCents"`;
      },
    },

    /** One create for the customer, and a bulk create each for the orders and for their items. */
    'three-creates': {
      importCustomer: ({ orders, ...customer }) =>
        prisma.$transaction(async (tx) => {
          const stored = await tx.customer.create({ data: customer });
          // Nothing promises that the orders come back in the order given. So each is found by a value that only one
          // order of this customer has: here, its time. An import often has a number for that.
          const created = await tx.order.createManyAndReturn({
            data: orders.map(({ items: _, ...order }) => ({ ...order, customerId: stored.id })),
            select: { id: true, placedAt: true },
          });
          await tx.orderItem.createMany({
            data: created.flatMap(({ id, placedAt }) =>
              (
                orders.find((order) => order.placedAt.getTime() === placedAt.getTime())?.items ?? []
              ).map((item) => ({ ...item, orderId: id })),
            ),
          });
          return stored;
        }),
    },
  }) satisfies Calls['otherWays'];
