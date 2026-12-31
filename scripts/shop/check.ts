import type { Answers } from '../check.ts';
import { main, requireNode, requireOnlyRun } from '../tools.ts';
import { answersOf, CUSTOMER_COUNT, problemsOf, requireNoneUnexpected } from './answers.ts';
import { prepareClients, startShop } from './clients.ts';
import { prepareDatabase } from './database.ts';

await main(async () => {
  requireNode();
  await requireOnlyRun();
  const names = process.argv.slice(2);
  const clients = await prepareClients(names.length > 0 ? names : ['latest']);
  const withFreshDatabase = await prepareDatabase({
    customers: CUSTOMER_COUNT,
    carts: CUSTOMER_COUNT,
  });

  let expected: Answers | undefined;
  let failed = 0;
  for (const client of clients) {
    let failure: Error | undefined;
    const problems = await withFreshDatabase(async (fresh) => {
      const shop = await startShop(client, fresh.url);
      try {
        const answers = await answersOf(shop, fresh);
        expected ??= requireNoneUnexpected(answers);
        return problemsOf(expected, answers).map(({ details }) => details);
      } finally {
        shop.stop();
      }
    }).catch((error: Error) => {
      failure = error;
      return [error.message];
    });
    // Without the first client's answers, there is nothing to compare the others with.
    if (expected === undefined) throw new Error(`${client.name} failed: ${problems.join('\n')}`);
    const result = failure
      ? 'FAILED       '
      : problems.length > 0
        ? 'WRONG ANSWERS'
        : 'same answers ';
    console.log(
      client === clients[0] ? `Comparing with ${client.name}` : `${result} ${client.name}`,
    );
    for (const problem of problems) console.log(`  ${problem}`);
    if (problems.length > 0) failed++;
  }
  if (failed > 0) {
    throw new Error(
      `${failed} of ${clients.length} failed, or answered differently from ${clients[0]?.name}. The details are above.`,
    );
  }
  console.log(`All gave the same ${Object.keys(expected ?? {}).length} answers.`);
});
