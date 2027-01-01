import type pg from 'pg';
import type { SingleCalls } from '../caller.ts';

const LATEST_ORDER_OF_EACH = `
  select distinct on ("customerId") * from "Order"
  where "customerId" > $1 and "customerId" <= $1 + 50
  order by "customerId", id desc`;

const CREATE_PRODUCT = `
  insert into "Product" (sku, name, description, "priceCents", stock, attributes)
  values ($1, $2, $3, $4, $5, $6) returning *`;

const STORE_PRICE_LINE = `
  insert into "Product" (sku, name, description, "priceCents", stock, attributes)
  values ($1, $2, $3, $4, 0, '{}')
  on conflict (sku) do update set name = excluded.name, "priceCents" = excluded."priceCents"
  returning *`;

/** Calls that are only measured by themselves, without the web server. */
export const singleCallsOf = (pool: pg.Pool): SingleCalls => ({
  async customer(id) {
    const { rows } = await pool.query('select * from "Customer" where id = $1', [id]);
    return rows[0] ?? null;
  },
  async customers(after, limit) {
    const { rows } = await pool.query(
      'select * from "Customer" where id > $1 order by id limit $2',
      [after, limit],
    );
    return rows;
  },
  async latestOrderOfEach(after) {
    const { rows } = await pool.query(LATEST_ORDER_OF_EACH, [after]);
    return rows;
  },
  async createProduct({ sku, name, description, priceCents, stock, attributes }) {
    const values = [sku, name, description, priceCents, stock, attributes];
    const { rows } = await pool.query(CREATE_PRODUCT, values);
    return rows[0];
  },
  async changePrice(id, priceCents) {
    const { rows } = await pool.query(
      'update "Product" set "priceCents" = $2 where id = $1 returning *',
      [id, priceCents],
    );
    return rows[0] ?? null;
  },
  async storePriceLine({ sku, name, description, priceCents }) {
    const { rows } = await pool.query(STORE_PRICE_LINE, [sku, name, description, priceCents]);
    return rows[0];
  },
  async deleteProduct(sku) {
    const { rows } = await pool.query('delete from "Product" where sku = $1 returning *', [sku]);
    return rows[0] ?? null;
  },
});
