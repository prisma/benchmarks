/** The memory of the servers: of all tools at the same time during steady traffic, and of each during an export. */
import { createHash } from 'node:crypto';
import { readFileSync, statfsSync } from 'node:fs';
import { shuffled } from '../tools.ts';
import { type Client, type Limits, type ShopServer, startShop, ToolFailed } from './clients.ts';
import type { FreshDatabase, MeasuredDatabase } from './database.ts';
import { send } from './load.ts';
import {
  foreignText,
  type Measurement,
  type MemoryAt,
  type Missing,
  plainTextOf,
  type Task,
} from './results.ts';
import { openSliceTogether, SERVERS_TOGETHER } from './server-slice.ts';
import {
  describe,
  failuresIn,
  measurementsWithoutFigures,
  missingAfter,
  type Plan,
  type PlannedStep,
  seedOf,
  stockOf,
  TooManyFailed,
} from './steps.ts';
import { type Load, pathInWay, REQUESTS, randomOf, tokenOf, trafficOf } from './traffic.ts';
import { highestMemoryOf, isRunning, memoryOf } from './usage.ts';

/**
 * What all servers may use at the same time. Each has its usual limit, but together these would be more than the machine
 * has. With 12 GB, 4 are left for the files of PostgreSQL, 1 for its buffers, and 2 for all else.
 */
const TOGETHER_MEMORY_GB = 4.5;

const TRAFFIC = REQUESTS.filter(({ share }) => share > 0);

export const memoryStepsOf = (plan: Plan): (PlannedStep & { readonly load: Load })[] => {
  const rest = { step: 'memory', shopName: 'grown', requests: TRAFFIC, roundTripMs: 1 } as const;
  return [
    { ...rest, load: { perSecond: 10 }, seconds: plan.memoryLittleSeconds },
    { ...rest, load: { perSecond: 100 }, seconds: plan.memorySteadySeconds },
  ];
};

/** For a step that sends one kind of request, which isn't among those of the shop's traffic. */
export const requestNamed = (name: Task) => ({
  ...{ name, version: 1, share: 0, answerNames: /^$/ },
  next() {
    throw new Error(`"${name}" is no part of the traffic.`);
  },
});

export const EXPORTED_ITEMS = 100_000;
export const exportStepsOf = ({ exports }: Client): PlannedStep[] =>
  (exports?.ways ?? []).map((way) => ({
    ...{ step: 'memory', shopName: 'grown', requests: [requestNamed('export')], way },
    ...{ load: { atOnce: 1 }, seconds: 0, roundTripMs: 1 },
  }));

/** Those whose memory and cold starts are measured. */
export const mainClientsOf = (clients: readonly Client[]) =>
  clients.filter(({ way }) => way.role === 'main');

export interface PartSetting {
  readonly clients: readonly Client[];
  readonly database: MeasuredDatabase;
  readonly limits: Limits;
  readonly plan: Plan;
}

export const notInstalled = (error: string): Missing => ({
  reason: 'not installed',
  details: foreignText(error),
});

const COLLECTION = /Mark-Compact.*? -> (\d+(?:\.\d+)?) \(/g;
/** What V8 says was still in use after each full garbage collection, in MB. Needs `--trace-gc`. */
export const inUseAfterCollections = (text: string): number[] =>
  [...text.matchAll(COLLECTION)].map(([, mb]) => Number(mb));

/** V8 writes a line for each collection to stdout. Bun has nothing of the kind. */
const tracing = ({ command: [program, ...args], runtime }: Client): string[] =>
  program === undefined
    ? []
    : [program, ...(runtime.startsWith('Node') ? ['--trace-gc'] : []), ...args];

interface Watched {
  readonly client: Client;
  readonly over: MemoryAt[];
  readonly inUse: MemoryAt[];
  shop?: ShopServer;
  missing?: Missing;
}

/** In MB, or nothing if this process may not read it. */
function filesOf({ pid }: MeasuredDatabase): number | undefined {
  try {
    const { blocks, bfree, bsize } = statfsSync(`/proc/${pid}/root/var/lib/postgresql`);
    return ((blocks - bfree) * bsize) / 1024 ** 2;
  } catch {
    return undefined;
  }
}
const availableMb = () =>
  Number(/^MemAvailable:\s*(\d+) kB$/m.exec(readFileSync('/proc/meminfo', 'utf8'))?.[1]) / 1024;

/**
 * All servers at the same time, on one shop, first with little and then with steady traffic. Their response times say
 * nothing, because they share a core, so only their memory is stored.
 */
export async function measureMemory(
  setting: PartSetting & {
    readonly generator: string;
    readonly loadCore: number;
    readonly id: string;
    readonly togetherGb?: number;
  },
): Promise<Measurement[]> {
  const { clients, database, limits, plan, generator, loadCore, id } = setting;
  const { togetherGb = TOGETHER_MEMORY_GB } = setting;
  const slice = await openSliceTogether(togetherGb);
  const before = slice.timesOverOwnLimit();
  const all: Watched[] = clients.map((client) => ({
    ...{ client, over: [], inUse: [] },
    ...(client.installError && { missing: notInstalled(client.installError) }),
  }));
  const measurements: Measurement[] = [];
  const steps = memoryStepsOf(plan);
  let least = availableMb();
  let mostFiles = filesOf(database);
  // Not the peak that Linux keeps: it would be that of an earlier run, because systemd keeps the slice.
  let mostTogether = 0;
  const now = (since: number) => Math.round((Date.now() - since) / 100) / 10;

  async function load(
    one: Watched,
    planned: (typeof steps)[number],
    stock: ReturnType<typeof stockOf>,
    since: number,
  ) {
    const { client, shop } = one;
    if (shop === undefined) return;
    const { requests, load, seconds } = planned;
    // Each has requests of its own, because all servers write to the same carts.
    const random = randomOf([seedOf(id, planned, load), client.name].join());
    const traffic = trafficOf(requests, load, seconds, stock, random);
    try {
      const sent = await send(generator, [loadCore], shop.url, traffic, load, seconds);
      if (!isRunning(shop.pid)) throw await shop.howItEnded();
      const failed = failuresIn(sent);
      if (failed instanceof TooManyFailed) throw failed;
    } catch (error) {
      one.missing = missingAfter(error);
      console.error(
        `  ${client.name}, after ${now(since)} seconds: ${plainTextOf(one.missing.details)}`,
      );
      shop.stop();
    }
  }

  await database.shops.grown(async (fresh) => {
    await fresh.database.query('checkpoint');
    database.network.setRoundTrip(1);
    const stock = stockOf(fresh.size);
    let since = Date.now();
    try {
      for (const one of all) {
        if (one.missing) continue;
        const { client } = one;
        try {
          one.shop = await startShop({ ...client, command: tracing(client) }, fresh.url, {
            limits: { ...limits, slice: SERVERS_TOGETHER },
            onOutput(text) {
              for (const mb of inUseAfterCollections(text)) {
                one.inUse.push({ second: now(since), mb });
              }
            },
          });
        } catch (error) {
          one.missing = missingAfter(error);
          console.error(`  ${client.name}: ${plainTextOf(one.missing.details)}`);
        }
      }
      for (const planned of steps) {
        for (const { over, inUse } of all) {
          over.length = 0;
          inUse.length = 0;
        }
        since = Date.now();
        const start = new Date(since).toISOString();
        const failedBefore = new Set(all.filter(({ missing }) => missing));
        const read = () => {
          least = Math.min(least, availableMb());
          mostTogether = Math.max(mostTogether, slice.memoryMb());
          mostFiles = mostFiles && Math.max(mostFiles, filesOf(database) ?? 0);
          for (const { shop, missing, over } of all) {
            if (!shop || missing || !isRunning(shop.pid)) continue;
            over.push({ second: now(since), mb: memoryOf(shop.pid) });
          }
        };
        const timer = setInterval(read, plan.memoryEverySeconds * 1000);
        await Promise.all(
          all.filter(({ missing }) => !missing).map((one) => load(one, planned, stock, since)),
        ).finally(() => clearInterval(timer));
        read();
        const isOverTogether = slice.timesOverOwnLimit() > before;
        for (const one of all) {
          const { client, shop } = one;
          const [about] = describe(planned, planned.load, client, plan, database.version);
          const memoryOverTime = [...one.over];
          const observed = {
            memoryOverTime,
            ...(one.inUse.length > 0 && { memoryInUse: [...one.inUse] }),
          };
          if (isOverTogether && !failedBefore.has(one)) {
            // Linux ends the largest server then, which may have needed less than its own limit.
            const details = `All servers together needed more than their ${togetherGb} GB.`;
            one.missing = { reason: 'the test failed', details: foreignText(details), observed };
          }
          if (one.missing) {
            const { missing } = one;
            const isNew = !failedBefore.has(one);
            measurements.push({
              ...about,
              ...(isNew && { start }),
              missing: isNew
                ? { ...missing, observed: { ...missing.observed, ...observed } }
                : missing.reason === 'not installed' || shop === undefined
                  ? missing
                  : {
                      reason: 'not measured',
                      details: foreignText('The server had failed in an earlier step.'),
                    },
            });
            if (isOverTogether) shop?.stop();
            continue;
          }
          const last = memoryOverTime.at(-1);
          if (last === undefined) throw new Error('The memory of a server was never read.');
          const figures =
            'perSecond' in planned.load && planned.load.perSecond === 10
              ? { memoryMb: last.mb }
              : observed;
          measurements.push({ ...about, start, figures });
        }
      }
    } finally {
      for (const { shop } of all) shop?.stop();
    }
  });
  console.error(
    `  At the highest reading, all servers together used ${mostTogether.toFixed(0)} MB with the files that Linux had read for them, and the files of PostgreSQL ${mostFiles?.toFixed(0) ?? 'an unknown number of'} MB. At least ${least.toFixed(0)} MB of the machine were available.`,
  );
  return measurements;
}

/** Longer than a request of the shop may take, because nobody waits for an export at a page. */
const EXPORT_TIMEOUT_MS = 120_000;

/** What PostgreSQL itself says that the export holds. */
async function expectedExport({ database }: FreshDatabase): Promise<string> {
  const { rows } = await database.query(
    `select string_agg(concat_ws(',', id, "orderId", "productId", quantity, "priceCents"), E'\\n' order by id) || E'\\n' as text
     from (select * from "OrderItem" order by id limit $1) items`,
    [EXPORTED_ITEMS],
  );
  return hashOf(rows[0].text);
}
const hashOf = (text: string) => createHash('sha256').update(text).digest('hex');

/** Each way of each tool with a new server, because a process rarely gives memory back. */
export async function measureExports({
  clients,
  database,
  limits,
  plan,
}: PartSetting): Promise<Measurement[]> {
  const measurements: Measurement[] = [];
  const all = shuffled(
    clients.flatMap((client) => exportStepsOf(client).map((planned) => ({ client, planned }))),
  );
  await database.shops.grown(async (fresh) => {
    database.network.setRoundTrip(1);
    const expected = await expectedExport(fresh);
    for (const { client, planned } of all) {
      const load = { atOnce: 1 };
      const [about] = describe(planned, load, client, plan, database.version);
      if (client.installError) {
        measurements.push({ ...about, missing: notInstalled(client.installError) });
        continue;
      }
      const { way } = about;
      const start = new Date().toISOString();
      try {
        const figures = await memoryOfExport(client, way, fresh, limits, expected);
        measurements.push({ ...about, start, figures });
      } catch (error) {
        const missing =
          error instanceof WrongExport
            ? { reason: 'wrong answers' as const, details: foreignText(error.message) }
            : missingAfter(error);
        console.error(`  ${client.name}, ${way.option}: ${plainTextOf(missing.details)}`);
        measurements.push({ ...about, start, missing });
      }
    }
  });
  return measurements;
}

class WrongExport extends Error {}

async function memoryOfExport(
  client: Client,
  way: Measurement['way'],
  { url, size }: FreshDatabase,
  limits: Limits,
  expected: string,
) {
  const command = [
    ...(client.exports?.command ?? []),
    ...(way.option === 'with cursor' ? ['--cursor'] : []),
  ];
  const shop = await startShop({ ...client, command }, url, { limits });
  try {
    const { status } = await shop.ask('GET', `/products/${size.largeCategory + 1}`);
    if (status !== 200) throw new ToolFailed(`The first request was answered with ${status}.`);
    const memoryMb = memoryOf(shop.pid);
    const path = pathInWay(`/order-items?count=${EXPORTED_ITEMS}`, way);
    const text = await fetch(`${shop.url}${path}`, {
      headers: { authorization: `Bearer ${tokenOf(1)}` },
      signal: AbortSignal.timeout(EXPORT_TIMEOUT_MS),
    })
      .then(async (response) => {
        const body = await response.text();
        if (response.status !== 200) {
          throw new ToolFailed(`The export was answered with ${response.status}: ${body}`);
        }
        return body;
      })
      .catch(async (error: unknown) => {
        if (error instanceof ToolFailed) throw error;
        // A server that has just been ended is there for a moment yet.
        for (let tries = 0; tries < 20 && isRunning(shop.pid); tries++) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        if (!isRunning(shop.pid)) throw await shop.howItEnded();
        throw new ToolFailed(`The export failed: ${String(error)}`);
      });
    const highestMemoryMb = highestMemoryOf(shop.pid);
    if (hashOf(text) !== expected) {
      const lines = text.split('\n').length - 1;
      throw new WrongExport(`The export has ${lines} lines, and not all are as in the database.`);
    }
    return { memoryMb, highestMemoryMb };
  } finally {
    shop.stop();
  }
}

/** If a whole part of a run fails: what each of its measurements would have been. */
export const withoutPart = (
  { clients, plan, database }: Pick<PartSetting, 'clients' | 'plan' | 'database'>,
  stepsOf: (client: Client) => PlannedStep[],
  error: unknown,
): Measurement[] =>
  clients.flatMap((client) =>
    measurementsWithoutFigures(
      client,
      plan,
      database.version,
      client.installError ? notInstalled(client.installError) : missingAfter(error),
      stepsOf(client),
    ),
  );
