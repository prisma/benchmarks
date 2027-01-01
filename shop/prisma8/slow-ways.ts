import type { Calls } from '../server.ts';
import type { openDatabase } from './calls.ts';

/** Ways to do some of the tasks in calls.ts that make an app slow. */
export function slowWaysOf(db: ReturnType<typeof openDatabase>) {
  const { Customer, Order, Product } = db.orm.public;
  return {
    /** One query for the customers, and then one for the orders of each of them. */
    'queries-in-a-loop': {
      async customerList(after, limit) {
        const customers = await Customer.where((c) => c.id.gt(after))
          .orderBy((c) => c.id.asc())
          .limit(limit)
          .all();
        const withOrders = [];
        for (const customer of customers) {
          const orders = await Order.where({ customerId: customer.id })
            .orderBy((o) => o.id.desc())
            .limit(3)
            .all();
          withOrders.push({ ...customer, orders });
        }
        return withOrders;
      },
    },

    /** All orders of each customer, and all products of a category. */
    'no-limit': {
      customerList: (after, limit) =>
        Customer.where((c) => c.id.gt(after))
          .orderBy((c) => c.id.asc())
          .limit(limit)
          .include('orders', (orders) => orders.orderBy((o) => o.id.desc()))
          .all(),

      async productsInCategory(id) {
        const products = await Product.where((p) => p.categories.some({ id }))
          .select('id', 'name', 'priceCents', 'rating', 'reviewCount')
          .include('pictures', (pictures) => pictures.where({ position: 1 }).select('url', 'alt'))
          .orderBy((p) => p.id.desc())
          .all();
        return { products, total: products.length };
      },
    },

    /** The database reads the orders of all earlier pages, too. */
    offset: {
      allOrdersOnPage: (page) =>
        Order.orderBy((o) => o.id.desc())
          .offset((page - 1) * 20)
          .limit(20)
          .include('customer', (customer) => customer.select('name', 'email'))
          .all(),
    },

    /** One lookup for the customer of each order, all at the same time. */
    'concurrent-lookups': {
      async allOrders(before, limit) {
        const latest = Order.orderBy((o) => o.id.desc());
        const orders = await (before === undefined ? latest : latest.cursor({ id: before }))
          .limit(limit)
          .all();
        return Promise.all(
          orders.map(async (order) => ({
            ...order,
            customer: await Customer.whereUnique({ id: order.customerId })
              .select('name', 'email')
              .first(),
          })),
        );
      },
    },
  } satisfies Calls['otherWays'];
}
