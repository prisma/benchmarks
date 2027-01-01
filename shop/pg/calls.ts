import pg from 'pg';
import { CATEGORY_PAGE_SIZE, type Calls, CheckoutRefused } from '../server.ts';

export function openPool(databaseUrl: string): pg.Pool {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
  // Without a listener, an idle connection that breaks would end the process. The pool opens a new one.
  pool.on('error', (error) => console.error(error.message));
  return pool;
}

/** What the calls need of a pool. */
export interface Queryable {
  query(statement: string, values?: unknown[]): Promise<pg.QueryResult>;
}

const PRODUCT = `
  select *,
    (select coalesce(json_agg(p order by position), '[]') from "Picture" p where "productId" = $1) pictures,
    (select coalesce(json_agg(r), '[]') from (
      select * from "Review" where "productId" = $1 order by id desc limit 5
    ) r) reviews
  from "Product" where id = $1`;

const CATEGORY = `
  with member as materialized (
    select "productId" id from "ProductCategory" where "categoryId" = $1
  ), page as (
    select id, name, "priceCents", rating, "reviewCount", (
      select coalesce(json_agg(json_build_object('url', url, 'alt', alt)), '[]')
      from "Picture" where "productId" = "Product".id and position = 1
    ) pictures
    from (select id from member order by id desc limit $2 offset $3) m join "Product" using (id)
  )
  select (select count(*)::int from member) total,
    (select coalesce(json_agg(page order by id desc), '[]') from page) products`;

const ADD_TO_CART = `
  insert into "CartItem" ("cartId", "productId", quantity)
  select $1, id, 1 from "Product" where id = $2
  on conflict ("cartId", "productId") do update set quantity = "CartItem".quantity + 1`;

const CART = `
  select i.*, json_build_object('name', p.name, 'priceCents', p."priceCents") product
  from "CartItem" i join "Product" p on p.id = i."productId"
  where i."cartId" = $1 order by p.id`;

const MY_ORDERS = `
  select (select count(*)::int from "Order" where "customerId" = $1) total,
    o.*, items.items
  from (select * from "Order" where "customerId" = $1 order by id desc limit 10) o
  cross join lateral (
    select coalesce(json_agg(json_build_object(
      'productId', i."productId", 'quantity', i.quantity, 'priceCents', i."priceCents",
      'product', json_build_object('name', p.name)
    ) order by i.id), '[]') items
    from "OrderItem" i join "Product" p on p.id = i."productId" where i."orderId" = o.id
  ) items
  order by o.id desc`;

// These three have the limit in their text, because PostgreSQL then knows how few rows it will read, also when it
// plans a statement with a name for all values. The limit must be a number that the app has checked: in the text of a
// statement, a string from a request could change what the statement does.
const customerListOf = (limit: number) => `
  select c.*, latest.orders
  from (select * from "Customer" where id > $1 order by id limit ${limit}) c
  cross join lateral (
    select coalesce(json_agg(o), '[]') orders
    from (select * from "Order" where "customerId" = c.id order by id desc limit 3) o
  ) latest
  order by c.id`;

// One statement, so it is a transaction by itself. A second checkout of the same cart waits for the
// first one's `delete`, and then finds nothing. The products are locked in the order of their ids,
// because two checkouts that lock the same ones in different orders would wait for each other.
/** With a status, the order gets that one instead of the usual `open`. */
export const checkoutWith = (status?: 'unpaid') => `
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
    insert into "Order" ("customerId", "totalCents"${status ? ', status' : ''})
    select $2, sum(quantity * "priceCents")${status ? `, '${status}'` : ''} from line having count(*) > 0
    returning *
  ), items as (
    insert into "OrderItem" ("orderId", "productId", quantity, "priceCents")
    select placed.id, "productId", quantity, "priceCents" from placed, line
  )
  select * from placed`;
const CHECKOUT = checkoutWith();

const SPENDING = `
  select c.*, json_build_object('count', count, 'cents', cents) orders
  from (select * from "Customer" where id > $1 order by id limit 50) c
  cross join lateral (
    select count(*), coalesce(sum("totalCents"), 0) cents from "Order" where "customerId" = c.id
  ) total
  order by c.id`;

// Someone who packs skips the order that a colleague is taking, and doesn't wait for it.
const NEXT_TO_PACK = `
  update "Order" set status = 'packing'
  where id = (
    select id from "Order" where status = 'open' order by id limit 1 for update skip locked
  )
  returning *`;

// The customer comes from a subquery, because PostgreSQL reads all customers for a join when the list is longer.
const CUSTOMER_OF_ORDER = `(
  select json_build_object('name', name, 'email', email) from "Customer" where id = o."customerId"
) customer`;

const latestOrdersOf = (limit: number) => `
  select o.*, ${CUSTOMER_OF_ORDER} from "Order" o order by id desc limit ${limit}`;

const ordersBeforeOf = (limit: number) => `
  select o.*, ${CUSTOMER_OF_ORDER} from "Order" o where id < $1 order by id desc limit ${limit}`;

export const callsOf = (pool: Queryable): Calls => ({
  async product(id) {
    const { rows } = await pool.query(PRODUCT, [id]);
    const [product] = rows;
    if (product === undefined) return null;
    for (const review of product.reviews) review.createdAt = new Date(review.createdAt);
    return product;
  },
  async productsInCategory(id, page) {
    const { rows } = await pool.query(CATEGORY, [
      id,
      CATEGORY_PAGE_SIZE,
      (page - 1) * CATEGORY_PAGE_SIZE,
    ]);
    return rows[0];
  },
  async session(token) {
    const { rows } = await pool.query('select * from "Session" where token = $1', [token]);
    return rows[0] ?? null;
  },
  async addToCart(cartId, productId) {
    const { rowCount } = await pool.query(ADD_TO_CART, [cartId, productId]);
    if (rowCount === 0) return null;
    const { rows } = await pool.query(CART, [cartId]);
    return rows;
  },
  async myOrders(customerId) {
    const { rows } = await pool.query(MY_ORDERS, [customerId]);
    const orders = rows.map(({ total: _, ...order }) => order);
    return { orders, total: rows[0]?.total ?? 0 };
  },
  async customerList(after, limit) {
    const { rows } = await pool.query(customerListOf(limit), [after]);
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
  async customersWithSpending(after) {
    const { rows } = await pool.query(SPENDING, [after]);
    return rows;
  },
  async takeOrderToPack() {
    const { rows } = await pool.query(NEXT_TO_PACK);
    return rows[0] ?? null;
  },
  async allOrders(before, limit) {
    const { rows } = await (before === undefined
      ? pool.query(latestOrdersOf(limit))
      : pool.query(ordersBeforeOf(limit), [before]));
    return rows;
  },
  async orderWithTrackingNumber(trackingNumber) {
    const { rows } = await pool.query('select * from "Order" where "trackingNumber" = $1 limit 1', [
      trackingNumber,
    ]);
    return rows[0] ?? null;
  },
});
