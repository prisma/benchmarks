import { and, or } from '@prisma/orm-postgres/orm-client';
import { CATEGORY_PAGE_SIZE, type Calls, CheckoutRefused, newOrderOf } from '../server.ts';
import type { openDatabase } from './calls.ts';

/** Faster ways to do some of the tasks in calls.ts and more-calls.ts. */
export function otherWaysOf(db: ReturnType<typeof openDatabase>) {
  const { CartItem, Order, Product, ProductCategory } = db.orm.public;
  return {
    /**
     * Doesn't ask first whether the product exists, because the foreign key refuses one that doesn't. Not inside a
     * transaction: there, PostgreSQL refuses everything after the failed statement. A cart that doesn't exist would
     * give the same error, but this one comes from the session.
     */
    'no-lookup': {
      async addToCart(cartId, productId) {
        try {
          // `upsert()` can't add to the quantity that a line has. A checkout may delete the line between these two
          // calls, so they are repeated until one of them has counted the product. Without `conflictOn`, a line that
          // breaks another unique constraint would be skipped, too, and this would go on for ever.
          let counted = 0;
          while (counted === 0) {
            counted = await CartItem.createAndCount([{ cartId, productId, quantity: 1 }], {
              onConflict: 'skip',
              conflictOn: ['cartId', 'productId'],
            });
            if (counted === 0) {
              counted = await CartItem.where({ cartId, productId }).updateAndCount(
                (i, { fns }) => ({ quantity: fns.add(i.quantity, 1) }),
              );
            }
          }
        } catch (error) {
          // PostgreSQL's code for a foreign key that refuses.
          if (error instanceof Error && 'sqlState' in error && error.sqlState === '23503') {
            return null;
          }
          throw error;
        }
        return CartItem.where({ cartId })
          .orderBy((i) => i.productId.asc())
          .include('product', (product) => product.select('name', 'priceCents'))
          .all();
      },
    },

    /**
     * The total of a category counts the links between products and categories, and doesn't read the products.
     * Only for a list without any other condition on the product. Otherwise, the total is wrong.
     */
    'links-counted': {
      async productsInCategory(categoryId, page) {
        const [products, { total }] = await Promise.all([
          Product.where((p) => p.categories.some({ id: categoryId }))
            .select('id', 'name', 'priceCents', 'rating', 'reviewCount')
            .include('pictures', (pictures) => pictures.where({ position: 1 }).select('url', 'alt'))
            .orderBy((p) => p.id.desc())
            .offset((page - 1) * CATEGORY_PAGE_SIZE)
            .limit(CATEGORY_PAGE_SIZE)
            .all(),
          ProductCategory.where({ categoryId }).aggregate((a) => ({ total: a.count() })),
        ]);
        return { products, total };
      },
    },

    /** The same number of statements for every cart: two creates instead of a nested one, and one update in SQL. */
    'fewer-calls': {
      checkout: (customerId, cartId) =>
        db.transaction(async (tx) => {
          const { Cart, CartItem, Order, OrderItem } = tx.orm.public;
          const cart = await Cart.where({ id: cartId, customerId })
            .include('items', (items) =>
              items
                .orderBy((i) => i.productId.asc())
                .include('product', (product) => product.select('priceCents')),
            )
            .first();
          if (cart === null || cart.items.length === 0) throw new CheckoutRefused();

          const lines = cart.items.map(({ product, ...line }) => {
            if (product === null) throw new Error(`There is no product ${line.productId}`);
            return { ...line, product };
          });
          const { totalCents, items } = newOrderOf(lines);
          const order = await Order.create({ customerId, totalCents });
          await OrderItem.createAndCount(items.map((item) => ({ orderId: order.id, ...item })));
          // Locks the products in the order of their ids, because two checkouts that lock the same ones in
          // different orders would wait for each other.
          // This is right only if a product can't stand in an order twice. Otherwise, it reduces the stock by just one
          // of its quantities, without an error.
          await tx.execute(
            tx.raw.sql`
              update "Product" p set stock = p.stock - line.quantity
              from (
                select i."productId", i.quantity
                from "OrderItem" i join "Product" p on p.id = i."productId"
                where i."orderId" = ${order.id}
                order by p.id for no key update of p
              ) line
              where p.id = line."productId"`
              .affectedCount()
              .build(),
          );
          // Only the lines that were bought. If one has changed meanwhile, or is gone, the checkout is refused.
          const count = await CartItem.where({ cartId })
            .where((i) =>
              or(
                ...items.map((item) =>
                  and(i.productId.eq(item.productId), i.quantity.eq(item.quantity)),
                ),
              ),
            )
            .deleteAndCount();
          if (count < items.length) throw new CheckoutRefused();
          return order;
        }),
    },

    /** One statement locks the order and changes it, so it needs no transaction. */
    'one-statement': {
      async takeOrderToPack() {
        // Changes one order, although the call is named `updateAll`, because the condition names one id.
        const [order] = await Order.where((o, { fns }) =>
          fns.raw`${o.id} = (
            select id from "Order" where status = 'open' order by id limit 1 for update skip locked
          )`.returns('pg/bool@1'),
        ).updateAll({ status: 'packing' });
        return order ?? null;
      },
    },

    /**
     * For an app that needs page numbers: first the ids of the page, and then only these orders with their customers.
     * In one call, Prisma 8 looks up the customers of all orders that the offset skips.
     */
    'ids-first': {
      async allOrdersOnPage(page) {
        const ids = await Order.orderBy((o) => o.id.desc())
          .select('id')
          .offset((page - 1) * 20)
          .limit(20)
          .all();
        return Order.where((o) => o.id.in(ids.map(({ id }) => id)))
          .orderBy((o) => o.id.desc())
          .include('customer', (customer) => customer.select('name', 'email'))
          .all();
      },
    },

    /**
     * The whole price list in one SQL statement. It fails if a SKU stands in the list twice. And it skips what Prisma
     * fills in by itself, such as a value that it generates, so such a column has to stand in the SQL, too.
     */
    'one-SQL-statement': {
      async loadPriceList(lines) {
        const { affectedRows } = await db.execute(
          db.raw.sql`
            insert into "Product" (sku, name, description, "priceCents", stock, attributes)
          select sku, name, description, "priceCents", 0, '{}'
          from jsonb_to_recordset(${JSON.stringify(lines)}::jsonb)
            as line (sku text, name text, description text, "priceCents" integer)
          on conflict (sku) do update set name = excluded.name, "priceCents" = excluded."priceCents"`
            .affectedCount()
            .build(),
        );
        return affectedRows;
      },
    },

    /** One create for the customer, and a bulk create each for the orders and for their items. */
    'three-creates': {
      importCustomer: ({ orders, ...customer }) =>
        db.transaction(async (tx) => {
          const { Customer, Order, OrderItem } = tx.orm.public;
          const stored = await Customer.create(customer);
          // Nothing promises that the orders come back in the order given. So each is found by a value that only one
          // order of this customer has: here, its time. An import often has a number for that.
          const created = await Order.select('id', 'placedAt').createAll(
            orders.map(({ items: _, ...order }) => ({ ...order, customerId: stored.id })),
          );
          await OrderItem.createAndCount(
            created.flatMap(({ id, placedAt }) =>
              (
                orders.find((order) => order.placedAt.getTime() === placedAt.getTime())?.items ?? []
              ).map((item) => ({ ...item, orderId: id })),
            ),
          );
          return stored;
        }),
    },
  } satisfies Calls['otherWays'];
}
