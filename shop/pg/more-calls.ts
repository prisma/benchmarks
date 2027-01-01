import type pg from 'pg';
import { CheckoutRefused, type MoreCalls, PaymentRefused } from '../server.ts';
import { checkoutWith } from './calls.ts';

const ADD_PRODUCTS = `
  insert into "Product" (sku, name, description, "priceCents", stock, attributes)
  select sku, name, description, "priceCents", stock, attributes
  from jsonb_to_recordset($1) as product (
    sku text, name text, description text, "priceCents" integer, stock integer, attributes jsonb
  )`;

const LOAD_PRICE_LIST = `
  insert into "Product" (sku, name, description, "priceCents", stock, attributes)
  select sku, name, description, "priceCents", 0, '{}'
  from jsonb_to_recordset($1) as line (sku text, name text, description text, "priceCents" integer)
  on conflict (sku) do update set name = excluded.name, "priceCents" = excluded."priceCents"`;

// PostgreSQL returns the new ids in the order of the rows that it inserted.
const ADD_ORDERS = `
  insert into "Order" ("customerId", "placedAt", status, "totalCents")
  select $1, "placedAt", status, "totalCents"
  from jsonb_to_recordset($2) as "order" ("placedAt" timestamptz, status text, "totalCents" integer)
  returning id`;

const ADD_ITEMS = `
  insert into "OrderItem" ("orderId", "productId", quantity, "priceCents")
  select "orderId", "productId", quantity, "priceCents"
  from jsonb_to_recordset($1) as item (
    "orderId" integer, "productId" integer, quantity integer, "priceCents" integer
  )`;

const SALES_BY_DAY = `
  select to_char("placedAt" at time zone 'UTC', 'YYYY-MM-DD') "day",
    count(*)::int "count", sum("totalCents")::int "salesCents"
  from "Order" where "placedAt" >= $1 and "placedAt" < $2
  group by "day" order by "day"`;

const CANCEL_ORDER = `
  with cancelled as (
    update "Order" set status = 'cancelled' where id = $1 and status = 'unpaid' returning id
  ), line as (
    select p.id, i.quantity
    from cancelled join "OrderItem" i on i."orderId" = cancelled.id join "Product" p on p.id = i."productId"
    order by p.id for no key update of p
  )
  update "Product" p set stock = p.stock + line.quantity from line where p.id = line.id`;

/** The tasks that the shop has only for a pattern that makes an app slow. */
export const moreCallsOf = (pool: pg.Pool): MoreCalls => ({
  async addProducts(products) {
    const { rowCount } = await pool.query(ADD_PRODUCTS, [JSON.stringify(products)]);
    return rowCount ?? 0;
  },
  async loadPriceList(lines) {
    const { rowCount } = await pool.query(LOAD_PRICE_LIST, [JSON.stringify(lines)]);
    return rowCount ?? 0;
  },
  async importCustomer({ orders, ...customer }) {
    const client = await pool.connect();
    try {
      await client.query('begin');
      const {
        rows: [stored],
      } = await client.query(
        'insert into "Customer" (email, name, city, country) values ($1, $2, $3, $4) returning *',
        [customer.email, customer.name, customer.city, customer.country],
      );
      const { rows } = await client.query(ADD_ORDERS, [stored.id, JSON.stringify(orders)]);
      const items = orders.flatMap((order, i) =>
        order.items.map((item) => ({ orderId: rows[i].id, ...item })),
      );
      await client.query(ADD_ITEMS, [JSON.stringify(items)]);
      await client.query('commit');
      return stored;
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  },
  async salesByDay(from, until) {
    const { rows } = await pool.query(SALES_BY_DAY, [from, until]);
    return rows;
  },
  /**
   * Reserves the products, then asks for the payment, and then confirms or cancels the order. So no connection waits
   * for the payment service, and nobody pays for what is sold out. A real app also has to cancel the orders that
   * stay unpaid because it stopped in between.
   */
  async checkoutWithPayment(customerId, cartId, pay) {
    const { rows } = await pool.query(checkoutWith('unpaid'), [cartId, customerId]);
    const [order] = rows;
    if (order === undefined) throw new CheckoutRefused();
    if (!(await pay(order.totalCents))) {
      await pool.query(CANCEL_ORDER, [order.id]);
      throw new PaymentRefused();
    }
    const { rows: paid } = await pool.query(
      `update "Order" set status = 'open' where id = $1 and status = 'unpaid' returning *`,
      [order.id],
    );
    return paid[0];
  },
});
