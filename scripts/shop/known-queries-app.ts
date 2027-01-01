/** The shop on `pg` with planted queries, whose number, longest chain and records `known.ts` expects, and a planted failure. */
import { callsOf, openPool } from '../../shop/pg/calls.ts';
import { serve } from '../../shop/server.ts';

await serve((databaseUrl) => {
  const pool = openPool(databaseUrl);
  const calls = callsOf(pool);
  const query = () => pool.query('select 1');
  return {
    ...calls,
    /** Loads three customers, each in a row of its own. */
    async product(id) {
      await pool.query('select * from "Customer" order by id limit 3');
      return calls.product(id);
    },
    /** Loads a customer and two of their orders, packed into one row. */
    async productsInCategory(id, page) {
      const [found] = await Promise.all([
        calls.productsInCategory(id, page),
        pool.query(
          `select id, (select json_agg(o) from (
             select * from "Order" where "customerId" = 10 limit 2
           ) o) orders from "Customer" where id = 10`,
        ),
      ]);
      return found;
    },
    /** One beside the usual ones, and then two more, one after the other. The first loads a record, but PostgreSQL names no table for it. */
    async myOrders(customerId) {
      const [found] = await Promise.all([
        calls.myOrders(customerId),
        pool.query(`select name || '' as name from "Customer" limit 1`),
      ]);
      await query();
      await query();
      return found;
    },
    async allOrders() {
      throw new Error('planted');
    },
    async orderWithTrackingNumber(trackingNumber) {
      for (let i = 0; i < 5; i++) await query();
      return calls.orderWithTrackingNumber(trackingNumber);
    },
  };
});
