import pg from 'pg';
import { type Calls, CheckoutRefused, databaseUrl } from '../server.ts';

const pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
// Without a listener, an idle connection that breaks would end the process. The pool opens a new one.
pool.on('error', (error) => console.error(error.message));

const CUSTOMER_LIST = `
  select c.*, latest.orders
  from (select * from "Customer" where id > $1 order by id limit 50) c
  cross join lateral (
    select coalesce(json_agg(o), '[]') orders
    from (select * from "Order" where "customerId" = c.id order by id desc limit 3) o
  ) latest
  order by c.id`;

// One statement, so it is a transaction by itself. A second checkout of the same cart waits for the
// first one's `delete`, and then finds nothing. The products are locked in the order of their ids,
// because two checkouts that lock the same ones in different orders would wait for each other.
const CHECKOUT = `
  with bought as (
    delete from "CartItem" i using "Cart" c
    where i."cartId" = c.id and c.id = $1 and c."customerId" = $2
    returning i."productId", i.quantity
  ), line as (
    select p.id "productId", p."priceCents", bought.quantity
    from bought join "Product" p on p.id = bought."productId"
    order by p.id for no key update of p
  ), sold as (
    update "Product" p set stock = p.stock - line.quantity from line where p.id = line."productId"
  ), placed as (
    insert into "Order" ("customerId", "totalCents")
    select $2, sum(quantity * "priceCents") from line having count(*) > 0
    returning *
  ), items as (
    insert into "OrderItem" ("orderId", "productId", quantity, "priceCents")
    select placed.id, "productId", quantity, "priceCents" from placed, line
  )
  select * from placed`;

export const calls: Calls = {
  async product(id) {
    const { rows } = await pool.query('select * from "Product" where id = $1', [id]);
    return rows[0] ?? null;
  },
  async session(token) {
    const { rows } = await pool.query('select * from "Session" where token = $1', [token]);
    return rows[0] ?? null;
  },
  async customerList(after) {
    const { rows } = await pool.query(CUSTOMER_LIST, [after]);
    for (const { orders } of rows) {
      for (const order of orders) order.placedAt = new Date(order.placedAt);
    }
    return rows;
  },
  async checkout(customerId, cartId) {
    const { rows } = await pool.query(CHECKOUT, [cartId, customerId]);
    if (rows.length === 0) throw new CheckoutRefused();
    return rows[0];
  },
};
