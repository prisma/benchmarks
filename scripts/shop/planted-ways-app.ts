/** The shop on `pg` with other ways that are wrong, which `planted.ts` expects to be found. */
import { callsOf, openPool } from '../../shop/pg/calls.ts';
import { moreCallsOf } from '../../shop/pg/more-calls.ts';
import { slowWaysOf } from '../../shop/pg/slow-ways.ts';
import { addUpByDay, newOrderOf, serve } from '../../shop/server.ts';
import { CHECK_SIZE } from './answers.ts';
import { ordersIn } from './database.ts';

await serve((databaseUrl) => {
  const pool = openPool(databaseUrl);
  const calls = callsOf(pool);
  const more = moreCallsOf(pool);
  const { 'payment-in-the-transaction': paying } = slowWaysOf(pool);
  return {
    ...calls,
    ...more,
    otherWays: {
      /** Gives the oldest review first. */
      'three-reads-at-once': {
        async product(id) {
          const product = (await calls.product(id)) as { reviews: object[] } | null;
          return product && { ...product, reviews: product.reviews.toReversed() };
        },
      },
      /** Reads the quantity, and then writes one more, without looking whether it has changed or is gone. */
      'no-lookup': {
        async addToCart(cartId, productId) {
          const { rows } = await pool.query(
            'select quantity from "CartItem" where "cartId" = $1 and "productId" = $2',
            [cartId, productId],
          );
          if (rows.length === 0) return calls.addToCart(cartId, productId);
          await pool.query(
            'update "CartItem" set quantity = $3 where "cartId" = $1 and "productId" = $2',
            [cartId, productId, rows[0].quantity + 1],
          );
          const { rows: items } = await pool.query(
            `select i.*, json_build_object('name', p.name, 'priceCents', p."priceCents") product
             from "CartItem" i join "Product" p on p.id = i."productId" where "cartId" = $1 order by p.id`,
            [cartId],
          );
          return items;
        },
      },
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
        customerList: async (after, limit) =>
          ((await calls.customerList(after, limit)) as object[]).slice(0, -1),
      },
      /** Gives the orders of each customer with the oldest first. */
      'orders-in-a-second-statement': {
        async customerList(after, limit) {
          const customers = (await calls.customerList(after, limit)) as { orders: object[] }[];
          return customers.map((each) => ({ ...each, orders: each.orders.toReversed() }));
        },
      },
      /** Gives each customer one order too few. */
      'orders-in-raw-SQL': {
        async customerList(after, limit) {
          const customers = (await calls.customerList(after, limit)) as { orders: object[] }[];
          return customers.map((each) => ({ ...each, orders: each.orders.slice(0, 2) }));
        },
      },
      /** Has a limit, and another one than asked for. */
      'no-limit': {
        customerList: async (after) => calls.customerList(after, 3),
        productsInCategory: async (id) => calls.productsInCategory(id, 1),
      },
      /** Gives every order the customer of the first one. */
      'concurrent-lookups': {
        async allOrders(before, limit) {
          const orders = (await calls.allOrders(before, limit)) as { customer: object }[];
          return orders.map((order) => ({ ...order, customer: orders[0]?.customer }));
        },
      },
      /** Gives the page with the oldest order first. */
      'ids-first': {
        async allOrdersOnPage(page) {
          const before = ordersIn(CHECK_SIZE) + 1 - 20 * (page - 1);
          return ((await calls.allOrders(before, 20)) as object[]).toReversed();
        },
      },
      /** Forgets the last product, and says that all were added. */
      'creates-in-a-loop': {
        async addProducts(products) {
          await more.addProducts(products.slice(0, -1));
          return products.length;
        },
      },
      /** Leaves the products as they are that the shop has already. */
      'one-SQL-statement': {
        async loadPriceList(lines) {
          await more.loadPriceList(lines.filter(({ sku }) => sku.startsWith('LIST')));
          return lines.length;
        },
      },
      /** Gives all items to the first order. */
      'three-creates': {
        importCustomer: (customer) =>
          more.importCustomer({
            ...customer,
            orders: customer.orders.map((order, i) => ({
              ...order,
              items: i === 0 ? customer.orders.flatMap(({ items }) => items) : [],
            })),
          }),
      },
      /** Leaves the last order of these days out. */
      'adding-up-in-the-app': {
        async salesByDay(from, until) {
          const { rows } = await pool.query(
            `select "placedAt", "totalCents" from "Order" where "placedAt" >= $1 and "placedAt" < $2
             order by "placedAt"`,
            [from, until],
          );
          return addUpByDay(rows.slice(0, -1));
        },
      },
      /** Empties the cart also when the payment is refused. */
      'payment-in-the-transaction': {
        async checkoutWithPayment(customerId, cartId, pay) {
          try {
            return await paying.checkoutWithPayment(customerId, cartId, pay);
          } catch (error) {
            await pool.query('delete from "CartItem" where "cartId" = $1', [cartId]);
            throw error;
          }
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
