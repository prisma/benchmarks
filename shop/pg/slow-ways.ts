import type { Calls } from '../server.ts';
import type { Queryable } from './calls.ts';

const PRODUCTS_IN_CATEGORY = `
  select p.id, p.name, p."priceCents", p.rating, p."reviewCount", (
    select coalesce(json_agg(json_build_object('url', url, 'alt', alt)), '[]')
    from "Picture" where "productId" = p.id and position = 1
  ) pictures
  from "ProductCategory" c join "Product" p on p.id = c."productId"
  where c."categoryId" = $1 order by p.id desc`;

const CUSTOMERS_WITH_ALL_ORDERS = `
  select c.*, (
    select coalesce(json_agg(o order by o.id desc), '[]') from "Order" o where "customerId" = c.id
  ) orders
  from (select * from "Customer" where id > $1 order by id limit $2) c
  order by c.id`;

const ORDERS_ON_PAGE = `
  select o.*, json_build_object('name', c.name, 'email', c.email) customer
  from (select * from "Order" order by id desc limit 20 offset $1) o
  join "Customer" c on c.id = o."customerId"
  order by o.id desc`;

/** Ways to do some of the tasks in calls.ts that make an app slow. */
export const slowWaysOf = (pool: Queryable) =>
  ({
    /** One query for the customers, and then one for the orders of each of them. */
    'queries-in-a-loop': {
      async customerList(after, limit) {
        const { rows: customers } = await pool.query(
          'select * from "Customer" where id > $1 order by id limit $2',
          [after, limit],
        );
        for (const customer of customers) {
          const { rows } = await pool.query(
            'select * from "Order" where "customerId" = $1 order by id desc limit 3',
            [customer.id],
          );
          customer.orders = rows;
        }
        return customers;
      },
    },

    /** All orders of each customer, and all products of a category. */
    'no-limit': {
      async customerList(after, limit) {
        const { rows } = await pool.query(CUSTOMERS_WITH_ALL_ORDERS, [after, limit]);
        for (const { orders } of rows) {
          for (const order of orders) order.placedAt = new Date(order.placedAt);
        }
        return rows;
      },
      async productsInCategory(id) {
        const { rows } = await pool.query(PRODUCTS_IN_CATEGORY, [id]);
        return { products: rows, total: rows.length };
      },
    },

    /** The database reads the orders of all earlier pages, too. */
    offset: {
      async allOrdersOnPage(page) {
        const { rows } = await pool.query(ORDERS_ON_PAGE, [(page - 1) * 20]);
        return rows;
      },
    },

    /** One lookup for the customer of each order, all at the same time. */
    'concurrent-lookups': {
      async allOrders(before, limit) {
        const { rows: orders } = await (before === undefined
          ? pool.query('select * from "Order" order by id desc limit $1', [limit])
          : pool.query('select * from "Order" where id < $1 order by id desc limit $2', [
              before,
              limit,
            ]));
        return Promise.all(
          orders.map(async (order) => {
            const { rows } = await pool.query('select name, email from "Customer" where id = $1', [
              order.customerId,
            ]);
            return { ...order, customer: rows[0] };
          }),
        );
      },
    },
  }) satisfies Calls['otherWays'];
