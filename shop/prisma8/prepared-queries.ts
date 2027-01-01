import { and, or } from '@prisma/orm-postgres/orm-client';
import { CATEGORY_PAGE_SIZE, type Calls, CheckoutRefused, newOrderOf } from '../server.ts';
import { openDatabase } from './calls.ts';

const INT = 'pg/int4@1';
const TEXT = 'pg/text@1';

/**
 * The same tasks as in calls.ts, but each query that reads is built once, when the server starts. Queries that
 * write can't be prepared with the ORM, so those are the same, and calls.ts explains them.
 */
export async function openPreparedCalls(databaseUrl: string): Promise<Calls> {
  const db = openDatabase(databaseUrl);
  const { Cart, CartItem, Customer, Order, Product, Session } = db.orm.public;
  const latestOrders = Order.orderBy((o) => o.id.desc())
    .limit(20)
    .include('customer', (customer) => customer.select('name', 'email'));

  // By `where()`, because `whereUnique()` takes no parameter of a prepared query.
  const product = await db.prepare({ id: INT }, ({ id }) =>
    Product.where({ id })
      .include('pictures', (pictures) => pictures.orderBy((p) => p.position.asc()))
      .include('reviews', (reviews) => reviews.orderBy((r) => r.id.desc()).limit(5))
      .prepared.first(),
  );
  const productsInCategory = await db.prepare({ id: INT, offset: INT }, ({ id, offset }) =>
    Product.where((p) => p.categories.some({ id }))
      .select('id', 'name', 'priceCents', 'rating', 'reviewCount')
      .include('pictures', (pictures) => pictures.where({ position: 1 }).select('url', 'alt'))
      .orderBy((p) => p.id.desc())
      .offset(offset)
      .limit(CATEGORY_PAGE_SIZE)
      .prepared.all(),
  );
  const totalInCategory = await db.prepare({ id: INT }, ({ id }) =>
    Product.where((p) => p.categories.some({ id })).prepared.aggregate((a) => ({
      total: a.count(),
    })),
  );
  const session = await db.prepare({ token: TEXT }, ({ token }) =>
    Session.where({ token }).prepared.first(),
  );
  const productId = await db.prepare({ id: INT }, ({ id }) =>
    Product.where({ id }).select('id').prepared.first(),
  );
  const itemsInCart = await db.prepare({ cartId: INT }, ({ cartId }) =>
    CartItem.where({ cartId })
      .orderBy((i) => i.productId.asc())
      .include('product', (product) => product.select('name', 'priceCents'))
      .prepared.all(),
  );
  const ordersOfCustomer = await db.prepare({ customerId: INT }, ({ customerId }) =>
    Order.where({ customerId })
      .orderBy((o) => o.id.desc())
      .limit(10)
      .include('items', (items) =>
        items
          .select('productId', 'quantity', 'priceCents')
          .orderBy((i) => i.id.asc())
          .include('product', (product) => product.select('name')),
      )
      .prepared.all(),
  );
  const totalOfCustomer = await db.prepare({ customerId: INT }, ({ customerId }) =>
    Order.where({ customerId }).prepared.aggregate((a) => ({ total: a.count() })),
  );
  const customerList = await db.prepare({ after: INT }, ({ after }) =>
    Customer.where((c) => c.id.gt(after))
      .orderBy((c) => c.id.asc())
      .limit(50)
      .include('orders', (orders) => orders.orderBy((o) => o.id.desc()).limit(3))
      .prepared.all(),
  );
  const customersWithSpending = await db.prepare({ after: INT }, ({ after }) =>
    Customer.where((c) => c.id.gt(after))
      .orderBy((c) => c.id.asc())
      .limit(50)
      .include('orders', (orders) =>
        orders.combine({ count: orders.count(), cents: orders.sum('totalCents') }),
      )
      .prepared.all(),
  );
  const cartToOrder = await db.prepare({ id: INT, customerId: INT }, ({ id, customerId }) =>
    Cart.where({ id, customerId })
      // In this order, because two checkouts that change the same products in different orders
      // would wait for each other.
      .include('items', (items) =>
        items
          .orderBy((i) => i.productId.asc())
          .include('product', (product) => product.select('priceCents')),
      )
      .prepared.first(),
  );
  // Only for the other way to take an order, below.
  const oldestOpenOrder = await db.prepare({}, () =>
    Order.where({ status: 'open' })
      .orderBy((o) => o.id.asc())
      .select('id')
      .forUpdate({ skipLocked: true })
      .prepared.first(),
  );
  const firstOrders = await db.prepare({}, () => latestOrders.prepared.all());
  // By `where()`, because `cursor()` takes no parameter of a prepared query either.
  const ordersBefore = await db.prepare({ before: INT }, ({ before }) =>
    latestOrders.where((o) => o.id.lt(before)).prepared.all(),
  );
  const orderWithTrackingNumber = await db.prepare({ number: TEXT }, ({ number }) =>
    Order.where({ trackingNumber: number }).prepared.first(),
  );

  const runtime = db.runtime();
  return {
    product: (id) => product.query(runtime, { id }),

    async productsInCategory(id, page) {
      const offset = (page - 1) * CATEGORY_PAGE_SIZE;
      const [products, { total }] = await Promise.all([
        productsInCategory.query(runtime, { id, offset }),
        totalInCategory.query(runtime, { id }),
      ]);
      return { products, total };
    },

    session: (token) => session.query(runtime, { token }),

    async addToCart(cartId, id) {
      if ((await productId.query(runtime, { id })) === null) return null;
      let counted = 0;
      // Why it is repeated, and needs `conflictOn`, stands in calls.ts.
      while (counted === 0) {
        counted = await CartItem.createAndCount([{ cartId, productId: id, quantity: 1 }], {
          onConflict: 'skip',
          conflictOn: ['cartId', 'productId'],
        });
        if (counted === 0) {
          counted = await CartItem.where({ cartId, productId: id }).updateAndCount(
            (i, { fns }) => ({
              quantity: fns.add(i.quantity, 1),
            }),
          );
        }
      }
      return itemsInCart.query(runtime, { cartId });
    },

    async myOrders(customerId) {
      const [orders, { total }] = await Promise.all([
        ordersOfCustomer.query(runtime, { customerId }),
        totalOfCustomer.query(runtime, { customerId }),
      ]);
      return { orders, total };
    },

    // Always 50, because each query was built with its limit.
    customerList: (after) => customerList.query(runtime, { after }),

    checkout: (customerId, cartId) =>
      db.transaction(async (tx) => {
        const { CartItem, Order, Product } = tx.orm.public;
        const cart = await cartToOrder.query(tx, { id: cartId, customerId });
        if (cart === null || cart.items.length === 0) throw new CheckoutRefused();
        const lines = cart.items.map(({ product, ...line }) => {
          if (product === null) throw new Error(`There is no product ${line.productId}`);
          return { ...line, product };
        });
        const { totalCents, items } = newOrderOf(lines);
        const order = await Order.create({ customerId, totalCents, items: (i) => i.create(items) });
        for (const { productId, quantity } of items) {
          await Product.where({ id: productId }).updateAndCount((p, { fns }) => ({
            stock: fns.subtract(p.stock, quantity),
          }));
        }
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

    async customersWithSpending(after) {
      const customers = await customersWithSpending.query(runtime, { after });
      // The sum of no orders is null.
      return customers.map(({ orders: { count, cents }, ...customer }) => ({
        ...customer,
        orders: { count, cents: cents ?? 0 },
      }));
    },

    // Not prepared, because it would be much slower, and hide what the other requests gain: the ORM sends 'open' as
    // a parameter. From the sixth time on, PostgreSQL may use one plan for all values, and that can't use the index
    // of only the open orders.
    takeOrderToPack: () =>
      db.transaction(async (tx) => {
        const { Order } = tx.orm.public;
        const next = await Order.where({ status: 'open' })
          .orderBy((o) => o.id.asc())
          .select('id')
          .forUpdate({ skipLocked: true })
          .first();
        if (next === null) return null;
        return Order.where({ id: next.id }).updateFirst({ status: 'packing' });
      }),

    // Always 20.
    allOrders: (before) =>
      before === undefined
        ? firstOrders.query(runtime, {})
        : ordersBefore.query(runtime, { before }),

    orderWithTrackingNumber: (number) => orderWithTrackingNumber.query(runtime, { number }),

    otherWays: {
      'prepared-queries': {
        // Measured alone, to show how much slower it is.
        takeOrderToPack: () =>
          db.transaction(async (tx) => {
            const next = await oldestOpenOrder.query(tx, {});
            if (next === null) return null;
            return tx.orm.public.Order.where({ id: next.id }).updateFirst({ status: 'packing' });
          }),
      },
    },
  };
}
