import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { output, root } from '../builds.ts';
import { run as runProgram } from '../processes.ts';
import { allowedCores, main, onCores, requireNode, requireOnlyRun, shuffled } from '../tools.ts';
import { aboutRun } from './about.ts';
import {
  answersOf,
  inOtherWaysText,
  type Problem,
  problemsOf,
  requireNoneUnexpected,
  serverInOtherWays,
  slowAnswersOf,
  slowProblemsOf,
} from './answers.ts';
import { withoutWrongCases } from './cases.ts';
import {
  bundleClients,
  type Client,
  prepareClients,
  readPreparedClients,
  type ShopServer,
  startShop,
  writePreparedClients,
  youngShopOf,
} from './clients.ts';
import { coldStartStep, measureColdStarts } from './cold-starts.ts';
import { ordersIn, prepareMeasuredDatabase } from './database.ts';
import { prepareLoadGenerator } from './load.ts';
import {
  exportStepsOf,
  mainClientsOf,
  measureExports,
  measureMemory,
  memoryStepsOf,
  withoutPart,
} from './memory.ts';
import { PLANS } from './plans.ts';
import { postgresFromParent, rerunInNetworkOf, startMeasuredPostgres } from './postgres.ts';
import { measureQueries } from './queries.ts';
import {
  clientNameOf,
  type ForeignText,
  foreignText,
  hasOwnServers,
  isSingleCall,
  type Measurement,
  type Missing,
  plainTextOf,
  readRun,
  type SuppliesUsed,
  writeRun,
} from './results.ts';
import { withMemoryLimit } from './server-slice.ts';
import {
  countSingleCalls,
  measureSingleCalls,
  singleAnswersOf,
  singleProblemsOf,
  startCaller,
  withoutWrongCalls,
} from './single-calls.ts';
import {
  measurementsWithoutFigures,
  measureSlowQueries,
  measureSteps,
  missingAfter,
  SERVER_MEMORY_GB,
  shopsThatWaitFor,
  singleStepsOf,
  slowStepsOf,
  stepsOf,
  withoutWrongFigures,
} from './steps.ts';
import { tablesWithMachineOf } from './tables.ts';
import { isRunning } from './usage.ts';
import { measureCommit, prepareWalDelay, requireWalDelay } from './wal-delay.ts';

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
    writePreparedClients(
      await bundleClients(await prepareClients(positionals.length > 0 ? positionals : ['latest'])),
    );
  }
  const all = readPreparedClients();
  // A short run measures the faster options and the slow queries only on Node. Their code is the same on Bun, and
  // `shop:check` compares the answers on both.
  const clients = values.short
    ? all.flatMap((client) => {
        if (client.runtime.startsWith('Node')) return [client];
        const { slowQueries: _, ...others } = client;
        return client.way.role === 'main' ? [others] : [];
      })
    : all;
  const [reference] = clients;
  if (reference === undefined) throw new Error('There is nothing to measure.');
  const walDelayLibrary = await prepareWalDelay();
  const postgres =
    fromParent ?? startMeasuredPostgres([databaseCore, secondDatabaseCore], walDelayLibrary);
  if (postgres.isIsolated && fromParent === undefined)
    process.exit(await rerunInNetworkOf(postgres));

  // This process sends the load generator its requests, so it stays away from the other cores.
  const [pin, pinArgs] = onCores([loadCore], []);
  await runProgram([pin, '--all-tasks', '--pid', ...pinArgs.slice(1), String(process.pid)], root);
  const measuredCommitMs = await requireWalDelay(walDelayLibrary, () =>
    measureCommit(postgres.url),
  );
  console.error(
    `Filling two shops: a grown one with ${ordersIn(plan.sizes.grown)} orders, and a young one with ${ordersIn(plan.sizes.young)}`,
  );
  const database = await prepareMeasuredDatabase(plan.sizes, postgres);
  const { shops, network } = database;
  network.setRoundTrip(1);

  const order = shuffled(clients);
  const about = await aboutRun(order, postgres.databaseContainer, measuredCommitMs);
  const file = join(output, 'shop-results', `${about.id}.json`);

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
  const shopsOn = (server: ShopServer) => ({ grown: server, young: youngShopOf(server) });
  const answersIn = (name: 'grown' | 'young', shop: ShopServer, copies = shops) =>
    copies[name]((fresh) => answersOf(shop, fresh));

  const model = await serve(reference);
  const expected = await (async () => ({
    grown: requireNoneUnexpected(await answersIn('grown', shopsOn(model).grown)),
    young: requireNoneUnexpected(await answersIn('young', shopsOn(model).young)),
    slow: requireNoneUnexpected(
      await shops.grown((fresh) => slowAnswersOf(model, fresh, 'rightAnswer')),
    ),
  }))().finally(model.stop);

  const limits = { cores: [serverCore], memoryGb: SERVER_MEMORY_GB };
  const expectedOfCalls = await shops.grown(async (fresh) => {
    const caller = startCaller(reference, fresh.url, fresh.size, limits);
    return singleAnswersOf(caller, fresh).then(requireNoneUnexpected).finally(caller.stop);
  });
  /** In a process of their own, which is asked before and after, as a server is. */
  async function measureCalls(
    client: Client,
    counted: readonly Measurement[],
  ): Promise<Measurement[]> {
    const problems: Problem[] = [];
    const measured = await (async () => {
      if (client.installError) throw new Error('It is not installed.');
      const caller = await shops.grown(async (fresh) => {
        const started = startCaller(client, fresh.url, fresh.size, limits);
        problems.push(...(await singleProblemsOf(started, fresh, expectedOfCalls)));
        return started;
      });
      try {
        const figures = await shops.grown((fresh) =>
          measureSingleCalls({
            client,
            caller,
            database,
            fresh,
            loadCore: loadCore as number,
            plan,
          }),
        );
        if (caller.isRunning()) {
          problems.push(
            ...(await shops.grown((fresh) => singleProblemsOf(caller, fresh, expectedOfCalls))),
          );
        }
        return figures;
      } finally {
        caller.stop();
      }
    })().catch((error: unknown) => {
      const missing: Missing = client.installError
        ? { reason: 'not installed', details: foreignText(client.installError) }
        : missingAfter(error);
      console.error(`  The single calls could not be measured: ${plainTextOf(missing.details)}`);
      const steps = singleStepsOf(plan, client);
      return measurementsWithoutFigures(client, plan, database.version, missing, steps);
    });
    for (const { details } of problems) console.error(`  ${details}`);
    return withoutWrongCalls([...counted, ...measured], problems);
  }

  const suppliesUsed: Record<string, SuppliesUsed[string]> = {};
  /** A client that starts to answer wrongly may look fast, so the same server is asked before and after. */
  async function measure(
    client: Client,
    shop: ShopServer,
    counted: readonly Measurement[],
  ): Promise<Measurement[]> {
    const copies = shopsThatWaitFor(shop, shops);
    const found = (['grown', 'young'] as const).flatMap((shopName) => {
      const usual = shopsOn(shop)[shopName];
      const other = serverInOtherWays(usual);
      return (other ? [usual, other] : [usual]).map((asked) => ({
        ...{ shopName, asked, askedInOtherWays: asked === other, problems: [] as Problem[] },
      }));
    });
    const ask = async (name: 'grown' | 'young') => {
      for (const { asked, problems } of found.filter(({ shopName }) => shopName === name)) {
        // A server that has ended can't be asked, and its measurements say so.
        if (!isRunning(shop.pid)) return;
        problems.push(...problemsOf(expected[name], await answersIn(name, asked, copies)));
      }
    };
    const slowProblems: Awaited<ReturnType<typeof slowProblemsOf>> = [];
    const askSlow = async () => {
      if (!isRunning(shop.pid)) return;
      slowProblems.push(
        ...(await copies.grown((fresh) => slowProblemsOf(shop, fresh, expected.slow))),
      );
    };
    const setting = { client, shop, database, generator, loadCore, plan, id: about.id };
    await ask('grown');
    const measured = await copies.grown((grown) =>
      measureSteps({
        ...{ ...setting, grown },
        noteSupplies(used) {
          suppliesUsed[client.name] = used;
        },
        async withYoung(use) {
          await ask('young');
          return copies.young(use);
        },
      }),
    );
    await ask('grown');
    await ask('young');
    await askSlow();
    const slow = await copies
      .grown((grown) => copies.young((young) => measureSlowQueries({ ...setting, grown, young })))
      .catch((error: unknown) => {
        // The figures of the other steps stay.
        const missing = missingAfter(error);
        console.error(`  The slow queries could not be measured: ${plainTextOf(missing.details)}`);
        const steps = slowStepsOf(plan, client);
        return measurementsWithoutFigures(client, plan, database.version, missing, steps);
      });
    await askSlow();
    for (const { details } of slowProblems) console.error(`  ${details}`);
    const all = withoutWrongCases([...counted, ...measured, ...slow], slowProblems);
    return found.reduce((rest, { problems, ...how }) => {
      const where = [
        how.shopName === 'young' && 'In the young shop: ',
        how.askedInOtherWays && `${inOtherWaysText(client)} `,
      ];
      for (const { details } of problems) {
        console.error(`  ${where.filter(Boolean).join('')}${details}`);
      }
      return withoutWrongFigures(client, rest, how, problems);
    }, all);
  }

  const minutesOf = (client: Client) =>
    Math.ceil(
      [
        ...stepsOf(plan, client),
        ...slowStepsOf(plan, client),
        ...singleStepsOf(plan, client),
      ].reduce(
        (sum, { seconds, leftOut }) => sum + (leftOut ? 0 : seconds),
        client.singleCalls ? plan.singleWarmUpSeconds : 0,
      ) / 60,
    );
  const measurements: Measurement[] = [];
  const sqlTexts: Record<string, ForeignText> = {};
  const store = (
    state: { readonly isUnfinished?: boolean },
    /** Of a part that isn't over yet. */
    soFar: readonly Measurement[] = [],
  ) =>
    writeRun(file, {
      ...{ ...about, sqlTexts, suppliesUsed, ...state },
      measurements: [...measurements, ...soFar],
    });
  for (const [i, client] of order.entries()) {
    console.error(`${i + 1} of ${order.length}: ${client.name}, about ${minutesOf(client)} min`);
    // Nothing is timed here, so the answers may come without a delay on the network.
    network.setRoundTrip(0);
    const counted = await measureQueries(client, plan, database);
    const countedCalls = await countSingleCalls(client, plan, database);
    Object.assign(sqlTexts, counted.sqlTexts, countedCalls.sqlTexts);
    network.setRoundTrip(1);
    let shop: ShopServer | undefined;
    try {
      if (client.installError) throw new Error('It is not installed.');
      shop = await serve(client);
      measurements.push(...(await measure(client, shop, counted.measurements)));
    } catch (error) {
      const missing: Missing = client.installError
        ? { reason: 'not installed', details: foreignText(client.installError) }
        : missingAfter(error);
      console.error(`  ${plainTextOf(missing.details)}`);
      measurements.push(
        ...counted.measurements,
        ...measurementsWithoutFigures(client, plan, database.version, missing, [
          ...stepsOf(plan, client),
          ...slowStepsOf(plan, client),
        ]),
      );
    } finally {
      shop?.stop();
    }
    if (client.singleCalls) {
      measurements.push(...(await measureCalls(client, countedCalls.measurements)));
    }
    store({ isUnfinished: true });
  }
  // After all others, so that a night that is stopped early loses none of their steps.
  const setting = { clients: mainClientsOf(order), database, limits, plan };
  /** The finished steps of the hour. */
  let ofHour: readonly Measurement[] = [];
  for (const { what, stepsOf, measure } of [
    {
      what: `New servers, each started ${plan.coldStarts} times`,
      stepsOf: () => [coldStartStep],
      measure: () => measureColdStarts(setting),
    },
    {
      what: 'The memory of an export, in each way',
      stepsOf: exportStepsOf,
      measure: () => measureExports(setting),
    },
    {
      what: `The memory of all servers at the same time, about ${Math.ceil((plan.memoryLittleSeconds + plan.memorySteadySeconds) / 60)} min`,
      stepsOf: () => memoryStepsOf(plan),
      measure: () =>
        measureMemory({
          ...{ ...setting, generator, loadCore, id: about.id },
          onStep(soFar) {
            ofHour = [...soFar];
            store({ isUnfinished: true }, ofHour);
          },
        }),
    },
  ]) {
    console.error(what);
    measurements.push(
      ...(await measure().catch((error: unknown) => {
        console.error(`  ${error instanceof Error ? error.message : String(error)}`);
        return [...ofHour, ...withoutPart(setting, stepsOf, error, ofHour)];
      })),
    );
    store({ isUnfinished: true });
  }
  store({});
  console.log(tablesWithMachineOf(readRun(file)));
  console.error(`The results are in ${file}`);
  // A tool that fails at some load is a result. One without any figures points to a mistake of ours.
  const withFigures = (which: (each: Measurement) => boolean) =>
    new Set(
      measurements
        .filter((each) => each.figures && each.step !== 'counting queries' && which(each))
        .map(({ tool, way, conditions }) => clientNameOf(tool, way, conditions.runtime)),
    ).size;
  const servers = withFigures((each) => !isSingleCall(each) && !hasOwnServers(each));
  const ofCalls = order.filter(({ singleCalls }) => singleCalls).length;
  const callers = withFigures(isSingleCall);
  const refused = measurements.filter(
    ({ missing }) => missing?.reason === 'wrong answers' || missing?.reason === 'the test failed',
  );
  const reasons = [
    refused.length > 0 &&
      `${refused.length} of ${measurements.length} measurements have no figures, because answers were wrong or the benchmark itself failed.`,
    servers < order.length &&
      `Nothing could be measured for ${order.length - servers} of ${order.length} servers.`,
    callers < ofCalls &&
      `No single call could be measured for ${ofCalls - callers} of ${ofCalls} processes.`,
  ].filter(Boolean);
  if (reasons.length > 0) {
    throw new Error(`${reasons.join(' ')} The details are above the tables, and in the results.`);
  }
});
