import { and, or } from '@prisma/orm-postgres/orm-client';
import { CATEGORY_PAGE_SIZE, type Calls, CheckoutRefused, newOrderOf } from '../server.ts';
import type { openDatabase } from './calls.ts';

/** Faster ways to do three of the tasks in calls.ts. */
export function otherWaysOf(db: ReturnType<typeof openDatabase>) {
  const { Order, Product, ProductCategory } = db.orm.public;
  return {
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
  } satisfies Calls['otherWays'];
}
