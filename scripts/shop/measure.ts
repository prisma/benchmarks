import { cpus, release, totalmem } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { commitAt, output, root } from '../builds.ts';
import { run as runProgram } from '../processes.ts';
import { allowedCores, main, onCores, requireNode, requireOnlyRun, shuffled } from '../tools.ts';
import { answersOf, type Problem, problemsOf, requireNoneUnexpected } from './answers.ts';
import {
  type Client,
  prepareClients,
  readPreparedClients,
  type ShopServer,
  startShop,
  withMemoryLimit,
  writePreparedClients,
  youngShopOf,
} from './clients.ts';
import { GROWN, ordersIn, POSTGRES_SETTINGS, prepareMeasuredDatabase, YOUNG } from './database.ts';
import { prepareLoadGenerator } from './load.ts';
import { postgresFromParent, rerunInNetworkOf, startMeasuredPostgres } from './postgres.ts';
import {
  clientNameOf,
  FULL_WARM_UP_SECONDS,
  type Measurement,
  type Missing,
  readRun,
  toolNameOf,
  writeRun,
} from './results.ts';
import {
  measurementsWithoutFigures,
  measureSteps,
  missingAfter,
  SERVER_MEMORY_GB,
  stepsOf,
  withoutWrongFigures,
} from './steps.ts';
import { tablesOf } from './tables.ts';
import { isRunning } from './usage.ts';

// The young shop has only a short warm-up and 10 requests per second, so it needs few carts and open orders.
const YOUNG_SIZE = { ...YOUNG, openCarts: 50_000, cartsToCheckOut: 10_000, openOrders: 10_000 };

/** Seconds for each step, and the sizes of the shops. */
const PLANS = {
  full: {
    ...{ warmUpSeconds: FULL_WARM_UP_SECONDS, youngWarmUpSeconds: 10 },
    ...{ maximumSeconds: 12, trafficSeconds: 60, aloneSeconds: 30 },
    // `pg` would use up about 52,000 carts and 68,000 open orders in a full run, calculated from a short one.
    sizes: {
      grown: { ...GROWN, openCarts: 200_000, cartsToCheckOut: 150_000, openOrders: 150_000 },
      young: YOUNG_SIZE,
    },
  },
  short: {
    ...{ warmUpSeconds: 5, youngWarmUpSeconds: 2 },
    ...{ maximumSeconds: 1, trafficSeconds: 2, aloneSeconds: 1.5 },
    sizes: {
      grown: { ...GROWN, openCarts: 50_000, cartsToCheckOut: 25_000, openOrders: 25_000 },
      young: YOUNG_SIZE,
    },
  },
};

async function requireMemoryLimit(): Promise<void> {
  await runProgram([...withMemoryLimit(SERVER_MEMORY_GB), 'true'], root).catch((error: Error) => {
    throw new Error(
      `The measurement limits the memory of the servers with systemd, and that doesn't work here: ${error.message}`,
    );
  });
}

/**
 * In a night, the tools are installed before the internet is cut off, and must not reach it afterwards. This
 * tries to connect as a server would, because the internet is cut off separately for them and for this process.
 */
async function requireNoInternet(): Promise<void> {
  const connect = `const socket = require('node:net').connect(443, '1.1.1.1');
    socket.on('connect', () => { console.log('reached'); process.exit(); });
    socket.on('error', () => process.exit());
    setTimeout(() => process.exit(), 3000);`;
  const command = [...withMemoryLimit(SERVER_MEMORY_GB), process.execPath, '-e', connect];
  if ((await runProgram(command, root)) !== '') {
    throw new Error(
      'Nothing was measured, because the servers can reach the internet, at 1.1.1.1. With --offline they must not. On the machine of the nights, the service shop-offline cuts it off.',
    );
  }
}

await main(async () => {
  requireNode();
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      short: { type: 'boolean', default: false },
      // Measures what nights/prepare.ts installed, and only without internet.
      offline: { type: 'boolean', default: false },
    },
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
  const fromParent = postgresFromParent();
  if (fromParent === undefined) await requireOnlyRun();
  await requireMemoryLimit();
  if (values.offline || fromParent) await requireNoInternet();
  const generator = await prepareLoadGenerator();
  if (!values.offline && fromParent === undefined) {
    writePreparedClients(await prepareClients(positionals.length > 0 ? positionals : ['latest']));
  }
  const all = readPreparedClients();
  // A short run measures the faster options only on Node. Their code is the same on Bun, and `shop:check`
  // compares the answers on both.
  const clients = values.short
    ? all.filter(({ way, runtime }) => way.role === 'main' || runtime.startsWith('Node'))
    : all;
  const [reference] = clients;
  if (reference === undefined) throw new Error('There is nothing to measure.');
  const postgres = fromParent ?? startMeasuredPostgres([databaseCore, secondDatabaseCore]);
  if (postgres.isIsolated && fromParent === undefined)
    process.exit(await rerunInNetworkOf(postgres));

  // This process sends the load generator its requests, so it stays away from the other cores.
  const [pin, pinArgs] = onCores([loadCore], []);
  await runProgram([pin, '--all-tasks', '--pid', ...pinArgs.slice(1), String(process.pid)], root);
  console.error(
    `Filling two shops: a grown one with ${ordersIn(plan.sizes.grown)} orders, and a young one with ${ordersIn(plan.sizes.young)}`,
  );
  const database = await prepareMeasuredDatabase(plan.sizes, postgres);
  const { shops, network } = database;
  network.setRoundTrip(1);

  const start = new Date().toISOString();
  const id = start.replace(/[:.]/g, '-');
  const file = join(output, 'shop-results', `${id}.json`);
  const order = shuffled(clients);
  const about = {
    id,
    start,
    benchmarkCommit: await commitAt(root),
    machine: {
      processor: cpus()[0]?.model ?? 'unknown',
      cores: cpus().length,
      memoryGb: Math.round(totalmem() / 2 ** 30),
      system: `Linux ${release()}`,
    },
    databaseSettings: POSTGRES_SETTINGS,
    databaseContainer: postgres.databaseContainer,
    clientOrder: order.map(({ name }) => name),
    packages: Object.fromEntries(clients.map(({ tool }) => [toolNameOf(tool), tool.packages])),
  };

  const serve = (client: Client) =>
    shops
      .grown((grown) =>
        shops.young((young) =>
          startShop(client, grown.url, {
            limits: { cores: [serverCore], memoryGb: SERVER_MEMORY_GB },
            youngDatabaseUrl: young.url,
          }),
        ),
      )
      .catch(async (error) => {
        // If this fails, too, the tool isn't to blame.
        await requireMemoryLimit();
        throw error;
      });
  const answersIn = {
    grown: (shop: ShopServer) => shops.grown((fresh) => answersOf(shop, fresh)),
    young: (shop: ShopServer) => shops.young((fresh) => answersOf(youngShopOf(shop), fresh)),
  };

  const model = await serve(reference);
  const expected = await (async () => ({
    grown: requireNoneUnexpected(await answersIn.grown(model)),
    young: requireNoneUnexpected(await answersIn.young(model)),
  }))().finally(model.stop);

  /** A client that starts to answer wrongly may look fast, so the same server is asked before and after. */
  async function measure(client: Client, shop: ShopServer): Promise<Measurement[]> {
    const problems: Record<'grown' | 'young', Problem[]> = { grown: [], young: [] };
    // A server that has ended can't be asked, and its measurements say so.
    const ask = async (name: 'grown' | 'young') => {
      if (isRunning(shop.pid)) {
        problems[name].push(...problemsOf(expected[name], await answersIn[name](shop)));
      }
    };
    await ask('grown');
    const measured = await shops.grown((grown) =>
      measureSteps({
        ...{ client, shop, grown, database, generator, loadCore, plan, id },
        async withYoung(use) {
          await ask('young');
          return shops.young(use);
        },
      }),
    );
    await ask('grown');
    await ask('young');
    for (const { details } of problems.grown) console.error(`  ${details}`);
    for (const { details } of problems.young) console.error(`  In the young shop: ${details}`);
    const withoutGrown = withoutWrongFigures(measured, 'grown', problems.grown);
    return withoutWrongFigures(withoutGrown, 'young', problems.young);
  }

  const minutesOf = (client: Client) =>
    Math.ceil(
      stepsOf(plan, client).reduce(
        (sum, { seconds, leftOut }) => sum + (leftOut ? 0 : seconds),
        0,
      ) / 60,
    );
  const measurements: Measurement[] = [];
  for (const [i, client] of order.entries()) {
    console.error(`${i + 1} of ${order.length}: ${client.name}, about ${minutesOf(client)} min`);
    let shop: ShopServer | undefined;
    try {
      if (client.installError) throw new Error('It is not installed.');
      shop = await serve(client);
      measurements.push(...(await measure(client, shop)));
    } catch (error) {
      const missing: Missing = client.installError
        ? { reason: 'not installed', details: client.installError }
        : missingAfter(error);
      console.error(`  ${missing.details}`);
      measurements.push(...measurementsWithoutFigures(client, plan, database.version, missing));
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
      .map(({ tool, way, conditions }) => clientNameOf(tool, way, conditions.runtime)),
  );
  const refused = measurements.filter(
    ({ missing }) => missing?.reason === 'wrong answers' || missing?.reason === 'the test failed',
  );
  const reasons = [
    refused.length > 0 &&
      `${refused.length} of ${measurements.length} measurements have no figures, because answers were wrong or the benchmark itself failed.`,
    withFigures.size < order.length &&
      `Nothing could be measured for ${order.length - withFigures.size} of ${order.length} servers.`,
  ].filter(Boolean);
  if (reasons.length > 0) {
    throw new Error(`${reasons.join(' ')} The details are above the tables, and in the results.`);
  }
});
