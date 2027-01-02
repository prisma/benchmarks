/**
 * The shop on `pg`, in which each request for a product or a category also keeps as many bytes for good as the argument
 * says. With `beside`, they lie beside the heap, so that V8 doesn't end the server and Linux has to. `known.ts` measures it.
 */
import { callsOf, openPool } from '../../shop/pg/calls.ts';
import { serve } from '../../shop/server.ts';

const bytes = Number(process.argv[2]);
/** With `hang`, it stops answering these requests after the first 300, and has nothing to do then. */
const hangs = process.argv.includes('hang');
let asked = 0;
const answerOrHang = async () => {
  if (hangs && ++asked > 300) await new Promise(() => {});
};
const isBeside = process.argv.includes('beside');
const kept: (number[] | Buffer)[] = [];
const leak = () =>
  kept.push(
    isBeside
      ? Buffer.alloc(bytes, 1)
      : // On the heap, as what an app or a library forgets.
        Array.from({ length: bytes / 8 }, () => Math.random()),
  );

await serve((databaseUrl) => {
  const calls = callsOf(openPool(databaseUrl));
  return {
    ...calls,
    async product(id) {
      leak();
      await answerOrHang();
      return calls.product(id);
    },
    async productsInCategory(id, page) {
      leak();
      await answerOrHang();
      return calls.productsInCategory(id, page);
    },
  };
});
