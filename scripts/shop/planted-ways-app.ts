/** The shop on `pg` with other ways that are wrong, which `planted.ts` expects to be found. */
import { callsOf, openPool } from '../../shop/pg/calls.ts';
import { newOrderOf, serve } from '../../shop/server.ts';

await serve((databaseUrl) => {
  const pool = openPool(databaseUrl);
  const calls = callsOf(pool);
  return {
    ...calls,
    otherWays: {
      /** Counts the links of all categories. */
      'links-counted': {
        async productsInCategory(id, page) {
          const { rows } = await pool.query('select count(*)::int total from "ProductCategory"');
          return { ...(await calls.productsInCategory(id, page)), total: rows[0].total };
        },
      },
      /** Doesn't look whether another checkout has emptied the cart meanwhile. */
      'fewer-calls': {
        async checkout(customerId, cartId) {
          const { rows: cart } = await pool.query(
            `select i.*, json_build_object('priceCents', p."priceCents") product
             from "CartItem" i join "Product" p on p.id = i."productId" where "cartId" = $1`,
            [cartId],
          );
          const { rows } = await pool.query(
            'insert into "Order" ("customerId", "totalCents") values ($1, $2) returning *',
            [customerId, newOrderOf(cart).totalCents],
          );
          await pool.query('delete from "CartItem" where "cartId" = $1', [cartId]);
          return rows[0];
        },
      },
      /** Changes the order without a transaction, so others can take it after the first statement. */
      'one-statement': {
        async takeOrderToPack() {
          const { rows } = await pool.query(
            `select * from "Order" where status = 'open' order by id limit 1 for update skip locked`,
          );
          const [order] = rows;
          if (order === undefined) return null;
          await pool.query(`update "Order" set status = 'packing' where id = $1`, [order.id]);
          return { ...order, status: 'packing' };
        },
      },
      /** Leaves the last customer out. */
      'queries-in-a-loop': {
        customerList: async (after, limit) => calls.customerList(after, limit - 1),
      },
      /** Gives the orders of each customer with the oldest first. */
      'orders-in-a-second-statement': {
        async customerList(after, limit) {
          const customers = (await calls.customerList(after, limit)) as { orders: object[] }[];
          return customers.map((each) => ({ ...each, orders: each.orders.toReversed() }));
        },
      },
      /** Has a limit, and another one than asked for. */
      'no-limit': {
        customerList: async (after) => calls.customerList(after, 7),
        productsInCategory: async (id) => calls.productsInCategory(id, 1),
      },
      /** Gives every order the customer of the first one. */
      'concurrent-lookups': {
        async allOrders(before, limit) {
          const orders = (await calls.allOrders(before, limit)) as { customer: object }[];
          return orders.map((order) => ({ ...order, customer: orders[0]?.customer }));
        },
      },
      /** Begins one page too late. */
      offset: {
        async allOrdersOnPage(page) {
          const { rows } = await pool.query(
            `select o.*, json_build_object('name', c.name, 'email', c.email) customer
             from "Order" o join "Customer" c on c.id = o."customerId"
             order by o.id desc limit 20 offset $1`,
            [page * 20],
          );
          return rows;
        },
      },
    },
  };
});
