/** Fails if `publish.ts` would refuse the newest results of this machine, for example because a new field has no reader. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { output } from '../../builds.ts';
import { main } from '../../tools.ts';
import { page } from './page.ts';
import { readUntrustedRun } from './untrusted-run.ts';

await main(async () => {
  const results = join(output, 'shop-results');
  const file = readdirSync(results).toSorted().at(-1);
  if (file === undefined) throw new Error('There are no results yet.');
  page([{ file, run: readUntrustedRun(join(results, file)) }]);
  console.log(`The nights would publish ${file}.`);
});
