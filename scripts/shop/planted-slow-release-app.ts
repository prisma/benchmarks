/** The shop on `pg`, which goes on using a connection for a second after each list of customers. `known.ts` measures it. */
import { callsOf, openPool } from '../../shop/pg/calls.ts';
import { serve } from '../../shop/server.ts';

await serve((databaseUrl) => {
  const pool = openPool(databaseUrl);
  const calls = callsOf(pool);
  return {
    ...calls,
    async customerList(after, limit) {
      const customers = await calls.customerList(after, limit);
      const client = await pool.connect();
      setTimeout(() => client.release(), 1000);
      return customers;
    },
  };
});
