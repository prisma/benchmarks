import type pg from 'pg';
import { type Calls, CheckoutRefused, newOrderOf } from '../server.ts';

const CART = `
  select i."productId", i.quantity, json_build_object('priceCents', p."priceCents") product
  from "Cart" c join "CartItem" i on i."cartId" = c.id join "Product" p on p.id = i."productId"
  where c.id = $1 and c."customerId" = $2 order by p.id`;

const ITEMS = `
  insert into "OrderItem" ("orderId", "productId", quantity, "priceCents")
  select $1, * from unnest($2::int[], $3::int[], $4::int[])`;

const REMOVE_BOUGHT = `
  delete from "CartItem" where "cartId" = $1
  and ("productId", quantity) in (select * from unnest($2::int[], $3::int[]))`;

const LATEST_ORDERS_OF_CUSTOMERS = `
  select * from (
    select *, row_number() over (partition by "customerId" order by id desc) place
    from "Order" where "customerId" = any($1)
  ) o where place <= 3 order by id desc`;

export const otherWaysOf = (pool: pg.Pool) =>
  ({
    /**
     * For a database without an index on the customer of an order. The statement in calls.ts would search all orders
     * once for each customer, and this one searches them once for all customers.
     */
    'orders-in-a-second-statement': {
      async customerList(after, limit) {
        const { rows: customers } = await pool.query(
          'select * from "Customer" where id > $1 order by id limit $2',
          [after, limit],
        );
        const { rows: orders } = await pool.query(LATEST_ORDERS_OF_CUSTOMERS, [
          customers.map(({ id }) => id),
        ]);
        const ordersOf = Map.groupBy(orders, ({ customerId }) => customerId);
        return customers.map((customer) => ({
          ...customer,
          orders: (ordersOf.get(customer.id) ?? []).map(({ place: _, ...order }) => order),
        }));
      },
    },

    /**
     * The checkout in the same steps as in Prisma, each in a statement of its own. It is slower than the one statement
     * in calls.ts, and shows how much of Prisma's distance from that comes from the steps.
     */
    'same-steps-as-Prisma': {
      async checkout(customerId, cartId) {
        const client = await pool.connect();
        try {
          await client.query('begin');
          // In the order of the products' ids, because two checkouts that change the same products in different
          // orders would wait for each other.
          const { rows: cart } = await client.query(CART, [cartId, customerId]);
          if (cart.length === 0) throw new CheckoutRefused();
          const { totalCents, items } = newOrderOf(cart);
          const productIds = items.map(({ productId }) => productId);
          const quantities = items.map(({ quantity }) => quantity);
          const prices = items.map(({ priceCents }) => priceCents);

          const { rows } = await client.query(
            'insert into "Order" ("customerId", "totalCents") values ($1, $2) returning *',
            [customerId, totalCents],
          );
          const [order] = rows;
          await client.query(ITEMS, [order.id, productIds, quantities, prices]);
          for (const { productId, quantity } of items) {
            await client.query('update "Product" set stock = stock - $2 where id = $1', [
              productId,
              quantity,
            ]);
          }
          // Only the lines that were bought. If one has changed meanwhile, or is gone, the checkout is refused.
          const { rowCount } = await client.query(REMOVE_BOUGHT, [cartId, productIds, quantities]);
          if (rowCount !== items.length) throw new CheckoutRefused();
          await client.query('commit');
          return order;
        } catch (error) {
          await client.query('rollback');
          throw error;
        } finally {
          client.release();
        }
      },
    },
  }) satisfies Calls['otherWays'];
