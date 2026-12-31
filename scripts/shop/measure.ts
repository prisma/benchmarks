import { cpus, release, totalmem } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { commitAt, output, root } from '../builds.ts';
import { run as runProgram } from '../processes.ts';
import { allowedCores, main, onCores, requireNode, requireOnlyRun, shuffled } from '../tools.ts';
import { answersOf, problemsOf } from './answers.ts';
import { type Client, inGroupOf, prepareClients, type ShopServer, startShop } from './clients.ts';
import { MEASURED_SETTINGS, prepareMeasuredDatabase } from './database.ts';
import { prepareLoadGenerator } from './load.ts';
import { type Measurement, type Missing, readRun, writeRun } from './results.ts';
import {
  measuredNothing,
  measureSteps,
  missingAfter,
  SERVER_MEMORY_GB,
  ToolFailed,
  withoutWrongAnswers,
} from './steps.ts';
import { tablesOf } from './tables.ts';
import { isRunning } from './usage.ts';

/** Seconds for each step, and the size of the shop. */
const PLANS = {
  full: {
    ...{ warmUp: 240, maximum: 12, traffic: 60, alone: 30 },
    // More than twice as many carts as `pg` checked out in a full run on an AMD EPYC 9254.
    ...{ customers: 50_000, carts: 500_000 },
  },
  short: {
    ...{ warmUp: 10, maximum: 2, traffic: 5, alone: 3 },
    ...{ customers: 5_000, carts: 100_000 },
  },
};

/** A question was answered with the wrong status, or not at all. */
class WrongAnswers extends Error {}

await main(async () => {
  requireNode();
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { short: { type: 'boolean', default: false } },
  });
  const plan = values.short ? PLANS.short : PLANS.full;
  const [serverCore, databaseCore, secondDatabaseCore, loadCore] = allowedCores;
  if (
    serverCore === undefined ||
    databaseCore === undefined ||
    secondDatabaseCore === undefined ||
    loadCore === undefined
  ) {
    throw new Error(
      `The measurement needs four cores: one for the server, two for PostgreSQL, and one for what sends the requests. It may use only ${allowedCores.length}.`,
    );
  }
  await requireOnlyRun();
  await runProgram([...inGroupOf(SERVER_MEMORY_GB), 'true'], root).catch((error: Error) => {
    throw new Error(
      `The measurement limits the memory of the servers with systemd, and that doesn't work here: ${error.message}`,
    );
  });
  // This process sends the load generator its requests, so it stays away from the other cores.
  const [pin, pinArgs] = onCores([loadCore], []);
  await runProgram([pin, '--all-tasks', '--pid', ...pinArgs.slice(1), String(process.pid)], root);

  const generator = await prepareLoadGenerator();
  const clients = await prepareClients(positionals.length > 0 ? positionals : ['latest']);
  const [reference] = clients;
  if (reference === undefined) throw new Error('There is nothing to measure.');
  console.error(`Filling the shop with ${plan.customers} customers and ${plan.carts} carts`);
  const database = await prepareMeasuredDatabase(plan, [databaseCore, secondDatabaseCore]);
  const { withFreshDatabase, network } = database;
  network.setRoundTrip(1);

  const start = new Date().toISOString();
  const id = start.replace(/[:.]/g, '-');
  const file = join(output, 'shop-results', `${id}.json`);
  const order = shuffled(clients);
  const about = {
    id,
    start,
    benchmark: await commitAt(root),
    machine: {
      processor: cpus()[0]?.model ?? 'unknown',
      cores: cpus().length,
      memoryGb: Math.round(totalmem() / 2 ** 30),
      system: `Linux ${release()}`,
    },
    databaseSettings: MEASURED_SETTINGS,
    order: order.map(({ name }) => name),
    packages: Object.fromEntries(
      clients.map(({ tool }) => [`${tool.name} ${tool.version}`, tool.packages]),
    ),
  };

  const serve = (client: Client, url: string) =>
    startShop(client, url, { cores: [serverCore], memoryGb: SERVER_MEMORY_GB });
  const answersWithFreshRows = (shop: ShopServer) =>
    withFreshDatabase((fresh) => answersOf(shop, fresh));

  const model = await withFreshDatabase(({ url }) => serve(reference, url));
  const expected = await answersWithFreshRows(model).finally(model.stop);

  /** A client that starts to answer wrongly may look fast, so the same server is asked before and after. */
  async function measure(client: Client, shop: ShopServer): Promise<Measurement[]> {
    const problemsNow = async () => {
      const answers = await answersWithFreshRows(shop).catch((error: Error) => {
        throw new WrongAnswers(error.message);
      });
      return problemsOf(expected, answers);
    };
    const problems = await problemsNow();
    const measured = await withFreshDatabase((fresh) =>
      measureSteps({ client, shop, fresh, database, generator, loadCore, plan, id }),
    );
    // A server that has ended can't be asked, and its measurements say so.
    if (isRunning(shop.pid)) problems.push(...(await problemsNow()));
    for (const problem of problems) console.error(`  ${problem}`);
    return withoutWrongAnswers(measured, problems);
  }

  const measurements: Measurement[] = [];
  for (const [i, client] of order.entries()) {
    console.error(`${i + 1} of ${order.length}: ${client.name}`);
    let shop: ShopServer | undefined;
    try {
      shop = await withFreshDatabase(({ url }) => serve(client, url)).catch((error: Error) => {
        throw new ToolFailed(error.message);
      });
      measurements.push(...(await measure(client, shop)));
    } catch (error) {
      const missing: Missing =
        error instanceof WrongAnswers
          ? { reason: 'wrong answers', details: error.message }
          : missingAfter(error);
      console.error(`  ${missing.details}`);
      measurements.push(...measuredNothing(client, plan, missing));
    } finally {
      shop?.stop();
    }
    writeRun(file, { ...about, measurements });
  }
  console.log(tablesOf(readRun(file)));
  console.error(`The results are in ${file}`);
  // A tool that fails at some load is a result. One without any figures points to a mistake of ours.
  const withFigures = new Set(
    measurements
      .filter(({ figures }) => figures)
      .map(({ tool, conditions }) => `${tool.name} ${tool.version} ${conditions.runtime}`),
  );
  const refused = measurements.filter(
    ({ missing }) => missing?.reason === 'wrong answers' || missing?.reason === 'the test failed',
  );
  if (refused.length > 0 || withFigures.size < order.length) {
    throw new Error(
      `${refused.length} of ${measurements.length} measurements have no figures, because answers were wrong or the test failed, and ${order.length - withFigures.size} of ${order.length} servers have none at all. The details are above, and in the results.`,
    );
  }
});
