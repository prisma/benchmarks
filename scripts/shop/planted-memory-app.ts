/**
 * The shop on `pg`, in which each request for a product or a category also keeps as many bytes for good as the argument
 * says. `known.ts` measures it.
 */
import { callsOf, openPool } from '../../shop/pg/calls.ts';
import { serve } from '../../shop/server.ts';

const bytes = Number(process.argv[2]);
const kept: number[][] = [];
/** On the heap, as what an app or a library forgets, and not beside it as a buffer. */
const leak = () => kept.push(Array.from({ length: bytes / 8 }, () => Math.random()));

await serve((databaseUrl) => {
  const calls = callsOf(openPool(databaseUrl));
  return {
    ...calls,
    product(id) {
      leak();
      return calls.product(id);
    },
    productsInCategory(id, page) {
      leak();
      return calls.productsInCategory(id, page);
    },
  };
});
