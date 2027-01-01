/** The shop on `pg`, in which every second list of customers fails, unless they have long histories. `known.ts` measures it. */
import { callsOf, openPool } from '../../shop/pg/calls.ts';
import { serve } from '../../shop/server.ts';
import { CHECK_SIZE } from './answers.ts';

await serve((databaseUrl) => {
  const calls = callsOf(openPool(databaseUrl));
  let asked = 0;
  return {
    ...calls,
    async customerList(after, limit) {
      // The customers with long histories come after all others.
      if (after < CHECK_SIZE.customers && ++asked % 2 === 0) throw new Error('planted');
      return calls.customerList(after, limit);
    },
  };
});
