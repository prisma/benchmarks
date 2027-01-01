/** The shop on `pg` with planted queries, whose number and longest chain `known.ts` expects, and a planted failure. */
import { callsOf, openPool } from '../../shop/pg/calls.ts';
import { serve } from '../../shop/server.ts';

await serve((databaseUrl) => {
  const pool = openPool(databaseUrl);
  const calls = callsOf(pool);
  const query = () => pool.query('select 1');
  return {
    ...calls,
    async product(id) {
      await query();
      return calls.product(id);
    },
    async productsInCategory(id, page) {
      const [found] = await Promise.all([calls.productsInCategory(id, page), query()]);
      return found;
    },
    /** One beside the usual ones, and then two more, one after the other. */
    async myOrders(customerId) {
      const [found] = await Promise.all([calls.myOrders(customerId), query()]);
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
