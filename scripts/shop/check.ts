import type { Answers } from '../check.ts';
import { main, requireNode, requireOnlyRun } from '../tools.ts';
import { answersOf, CUSTOMERS, problemsOf } from './answers.ts';
import { prepareClients, startShop } from './clients.ts';
import { openShop } from './database.ts';

await main(async () => {
  requireNode();
  await requireOnlyRun();
  const names = process.argv.slice(2);
  const clients = await prepareClients(names.length > 0 ? names : ['latest']);
  const withCopy = await openShop(CUSTOMERS);

  let expected: Answers | undefined;
  let failed = 0;
  for (const client of clients) {
    const problems = await withCopy(async ({ url, database }) => {
      const shop = await startShop(client, url);
      try {
        const answers = await answersOf(shop, database);
        expected ??= answers;
        return problemsOf(expected, answers);
      } finally {
        shop.stop();
      }
    }).catch((error: Error) => [error.message]);
    // Without the first client's answers, there is nothing to compare the others with.
    if (expected === undefined) throw new Error(`${client.name} failed: ${problems.join('\n')}`);
    console.log(`${problems.length === 0 ? 'equal    ' : 'DIFFERENT'} ${client.name}`);
    for (const problem of problems) console.log(`  ${problem}`);
    if (problems.length > 0) failed++;
  }
  if (failed > 0) {
    throw new Error(`${failed} of ${clients.length} differ from ${clients[0]?.name}.`);
  }
  console.log(`All answered ${Object.keys(expected ?? {}).length} questions alike.`);
});
