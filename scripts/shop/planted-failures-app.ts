/** The shop on `pg`, in which every second list of customers fails. `known.ts` measures it. */
import { callsOf, openPool } from '../../shop/pg/calls.ts';
import { serve } from '../../shop/server.ts';

await serve((databaseUrl) => {
  const calls = callsOf(openPool(databaseUrl));
  let asked = 0;
  return {
    ...calls,
    async customerList(...given) {
      if (++asked % 2 === 0) throw new Error('planted');
      return calls.customerList(...given);
    },
  };
});
