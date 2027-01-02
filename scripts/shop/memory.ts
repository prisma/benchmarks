/** The memory of the servers: of all tools at the same time during steady traffic, and of each during an export. */
import { createHash } from 'node:crypto';
import { readFileSync, statfsSync } from 'node:fs';
import { shuffled } from '../tools.ts';
import { type Client, type Limits, type ShopServer, startShop, ToolFailed } from './clients.ts';
import type { FreshDatabase, MeasuredDatabase } from './database.ts';
import { send } from './load.ts';
import {
  type FailedRequests,
  foreignText,
  type Measurement,
  type MemoryAt,
  type Missing,
  type Observed,
  plainTextOf,
  type Task,
} from './results.ts';
import { openSliceTogether, SERVERS_TOGETHER } from './server-slice.ts';
import {
  countFailed,
  describe,
  measurementsWithoutFigures,
  missingAfter,
  type Plan,
  type PlannedStep,
  seedOf,
  stockOf,
} from './steps.ts';
import { pathInWay, REQUESTS, randomOf, tokenOf, trafficOf } from './traffic.ts';
import { coreBusyMs, highestMemoryOf, isRunning, memoryOf } from './usage.ts';

/**
 * What all servers may use at the same time. Each has its usual limit, but together these would be more than the machine
 * has. With 12 GB, 4 are left for the files of PostgreSQL, 1 for its buffers, and 2 for all else.
 */
const TOGETHER_MEMORY_GB = 4.5;
/** Of that. The rest is for what the servers need between two looks, and until the one that was stopped is gone. */
const STOP_AT_SHARE = 0.9;
const LIMIT_EVERY_MS = 250;
/**
 * With half of the answers, 1 KB that is lost in each request is still about 180 MB after the hour, more than the memory
 * of a server moves without a leak. With fewer, such a leak could go unseen.
 */
const LOWEST_SHARE_ANSWERED = 0.5;
/** Above it, we can't tell whether a server hangs by itself or gets too little of the core. */
const HAS_TIME_LEFT_BELOW = 0.9;
const STEADY_PER_SECOND = 100;

const TRAFFIC = REQUESTS.filter(({ share }) => share > 0);

export const memoryStepsOf = (
  plan: Plan,
): (PlannedStep & { readonly load: { readonly perSecond: number } })[] => {
  const rest = { step: 'memory', shopName: 'grown', requests: TRAFFIC, roundTripMs: 1 } as const;
  return [
    { ...rest, load: { perSecond: 10 }, seconds: plan.memoryLittleSeconds },
    { ...rest, load: { perSecond: STEADY_PER_SECOND }, seconds: plan.memorySteadySeconds },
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
  /** Its memory right after its start. */
  firstMb: number;
  /** Of this step, if anything was sent. */
  requests?: FailedRequests;
  /** Why it doesn't run any more. */
  missing?: Missing;
  hasEnded: boolean;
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
 * All servers at the same time, on one shop, first with little and then with steady traffic. They share a core and their
 * memory, so what one does can slow down another or leave it without memory. Hence only the end of a server counts
 * against its tool, and nothing that one server does takes the readings of another away. Response times aren't stored.
 */
export async function measureMemory(
  setting: PartSetting & {
    readonly generator: string;
    readonly loadCore: number;
    readonly id: string;
    readonly togetherGb?: number;
    /** Gets all measurements so far after each step. */
    readonly onStep?: (soFar: readonly Measurement[]) => void;
  },
): Promise<Measurement[]> {
  const { clients, database, limits, plan, generator, loadCore, id, onStep } = setting;
  const { togetherGb = TOGETHER_MEMORY_GB } = setting;
  const slice = await openSliceTogether(togetherGb);
  let timesOver = slice.timesOverOwnLimit();
  const all: Watched[] = clients.map((client) => ({
    ...{ client, over: [], inUse: [], firstMb: 0, hasEnded: false },
    ...(client.installError && { missing: notInstalled(client.installError) }),
  }));
  const measurements: Measurement[] = [];
  let least = availableMb();
  let mostFiles = filesOf(database);
  // Not the peak that Linux keeps: it would be that of an earlier run, because systemd keeps the slice.
  let mostTogether = 0;
  let since = Date.now();
  const now = () => Math.round((Date.now() - since) / 100) / 10;
  const hasHalfOfItsAnswers = ({ requests }: Watched) =>
    requests !== undefined &&
    requests.sent - requests.failed >= requests.sent * LOWEST_SHARE_ANSWERED;

  function noteEnd(one: Watched, missing: Missing) {
    one.missing = missing;
    console.error(`  ${one.client.name}, after ${now()} seconds: ${plainTextOf(missing.details)}`);
    one.shop?.stop();
  }

  function readMemoryOf({ shop, missing, over }: Watched) {
    const mb = shop && !missing ? memoryOf(shop.pid) : undefined;
    if (mb !== undefined) over.push({ second: now(), mb });
  }

  function read() {
    least = Math.min(least, availableMb());
    mostFiles = mostFiles && Math.max(mostFiles, filesOf(database) ?? 0);
    for (const one of all) readMemoryOf(one);
  }

  /** Ends the server that has grown most before Linux would end one, which would be the largest. */
  function keepWithinLimit() {
    const together = slice.memoryMb();
    mostTogether = Math.max(mostTogether, together);
    const timesOverNow = slice.timesOverOwnLimit();
    const isOver = timesOverNow > timesOver;
    const started = all.flatMap((one) => (one.shop ? [{ one, pid: one.shop.pid }] : []));
    for (const { one, pid } of started) {
      if (one.hasEnded || isRunning(pid)) continue;
      one.hasEnded = true;
      // Not before: Linux counts some time before the process is gone.
      timesOver = timesOverNow;
      if (isOver && !one.missing) {
        const details = `Linux ended it, because all servers together needed more than their ${togetherGb} GB before we could stop one. It had used ${one.firstMb.toFixed(0)} MB after its start, and ${one.over.at(-1)?.mb.toFixed(0) ?? 'an unknown number of'} MB at the last reading.`;
        noteEnd(one, {
          reason: 'stopped to leave memory for the others',
          details: foreignText(details),
        });
      }
    }
    if (together < togetherGb * 1024 * STOP_AT_SHARE) return;
    // One that was stopped gives its memory back only when it is gone.
    if (started.some(({ one }) => one.missing && !one.hasEnded)) return;
    const [most] = started
      .flatMap(({ one, pid }) => {
        const mb = one.missing ? undefined : memoryOf(pid);
        return mb === undefined ? [] : [{ one, mb, grown: mb - one.firstMb }];
      })
      .sort((a, b) => b.grown - a.grown);
    if (!most) return;
    const { one, mb } = most;
    readMemoryOf(one);
    const details = `It used ${one.firstMb.toFixed(0)} MB after its start and ${mb.toFixed(0)} MB after ${now()} seconds of this step, and had grown more than any other server. All of them together used ${together.toFixed(0)} MB, and may use ${togetherGb} GB. So we stopped it, and the others went on.`;
    noteEnd(one, {
      reason: 'stopped to leave memory for the others',
      details: foreignText(details),
    });
  }

  async function load(
    one: Watched,
    planned: ReturnType<typeof memoryStepsOf>[number],
    stock: ReturnType<typeof stockOf>,
  ) {
    const { client, shop } = one;
    if (shop === undefined) return;
    const { requests, load, seconds } = planned;
    // Each has requests of its own, because all servers write to the same carts.
    const random = randomOf([seedOf(id, planned, load), client.name].join());
    const traffic = trafficOf(requests, load, seconds, stock, random);
    try {
      const sent = await send(generator, [loadCore], shop.url, traffic, load, seconds);
      keepWithinLimit();
      if (one.missing) return;
      if (!isRunning(shop.pid)) throw await shop.howItEnded();
      one.requests = countFailed(sent);
    } catch (error) {
      if (!one.missing) noteEnd(one, missingAfter(error));
    }
  }

  /** Of a server that runs until the end of the step. */
  function resultOf(
    one: Watched,
    isSteady: boolean,
    observed: Observed & { readonly sharedCoreBusy: number },
  ): Pick<Measurement, 'figures' | 'missing'> {
    const { over, requests } = one;
    const { sharedCoreBusy } = observed;
    const last = over.at(-1);
    if (last === undefined || requests === undefined) {
      const details = foreignText('Its memory could not be read.');
      return { missing: { reason: 'the test failed', details, observed } };
    }
    const { failed, sent, firstFailure } = requests;
    if (!hasHalfOfItsAnswers(one)) {
      const isItsOwnFault = sharedCoreBusy < HAS_TIME_LEFT_BELOW && all.some(hasHalfOfItsAnswers);
      const why = isItsOwnFault
        ? 'had time left, and others had their answers, so the cause is this server itself'
        : 'may have been full, or no server had its answers, so this does not say which of them is the cause';
      const details = `Only ${sent - failed} of ${sent} requests were answered, too few to judge its memory by. The core that all servers share was ${(100 * sharedCoreBusy).toFixed(0)}% busy. It ${why}. The first failure: ${plainTextOf(firstFailure)}`;
      return {
        missing: {
          reason: isItsOwnFault ? 'the tool failed' : 'the test failed',
          ...{ details: foreignText(details), failedRequests: requests, observed },
        },
      };
    }
    return {
      figures: {
        ...(isSteady ? observed : { memoryMb: last.mb, sharedCoreBusy }),
        ...(failed > 0 && { failedRequests: requests }),
      },
    };
  }

  const busyMs = () => limits.cores.reduce((sum, core) => sum + coreBusyMs(core), 0);

  await database.shops.grown(async (fresh) => {
    await fresh.database.query('checkpoint');
    database.network.setRoundTrip(1);
    const stock = stockOf(fresh.size);
    const watching = setInterval(keepWithinLimit, LIMIT_EVERY_MS);
    try {
      for (const one of all) {
        if (one.missing) continue;
        const { client } = one;
        try {
          one.shop = await startShop({ ...client, command: tracing(client) }, fresh.url, {
            limits: { ...limits, slice: SERVERS_TOGETHER },
            onOutput(text) {
              for (const mb of inUseAfterCollections(text)) one.inUse.push({ second: now(), mb });
            },
          });
          one.firstMb = memoryOf(one.shop.pid) ?? 0;
        } catch (error) {
          noteEnd(one, missingAfter(error));
        }
      }
      for (const planned of memoryStepsOf(plan)) {
        for (const one of all) {
          one.over.length = 0;
          one.inUse.length = 0;
          delete one.requests;
        }
        since = Date.now();
        const start = new Date(since).toISOString();
        const busyBefore = busyMs();
        const missingBefore = new Set(all.filter(({ missing }) => missing));
        read();
        const reading = setInterval(read, plan.memoryEverySeconds * 1000);
        await Promise.all(
          all.filter(({ missing }) => !missing).map((one) => load(one, planned, stock)),
        ).finally(() => clearInterval(reading));
        read();
        const sharedCoreBusy =
          (busyMs() - busyBefore) / (Date.now() - since) / (limits.cores.length || 1);
        for (const one of all) {
          const { client, shop, missing } = one;
          const [about] = describe(planned, planned.load, client, plan, database.version);
          if (missing && missingBefore.has(one)) {
            const isKnown = missing.reason === 'not installed' || shop === undefined;
            const details = foreignText('The server had ended in an earlier step.');
            measurements.push({
              ...about,
              missing: isKnown ? missing : { reason: 'not measured', details },
            });
            continue;
          }
          const observed = {
            ...{ memoryOverTime: [...one.over], sharedCoreBusy },
            ...(one.inUse.length > 0 && { memoryInUse: [...one.inUse] }),
          };
          measurements.push({
            ...{ ...about, start },
            ...(missing
              ? { missing: { ...missing, observed } }
              : resultOf(one, planned.load.perSecond === STEADY_PER_SECOND, observed)),
          });
        }
        onStep?.(measurements);
      }
    } finally {
      clearInterval(watching);
      for (const { shop } of all) shop?.stop();
    }
  });
  console.error(
    `  At the highest reading, all servers together used ${mostTogether.toFixed(0)} MB, and the files of PostgreSQL ${mostFiles?.toFixed(0) ?? 'an unknown number of'} MB. At least ${least.toFixed(0)} MB of the machine were available.`,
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
    const response = await fetch(
      `${shop.url}${pathInWay(`/order-items?count=${EXPORTED_ITEMS}`, way)}`,
      {
        headers: { authorization: `Bearer ${tokenOf(1)}` },
        signal: AbortSignal.timeout(EXPORT_TIMEOUT_MS),
      },
    );
    const text = await response.text();
    if (response.status !== 200) {
      throw new ToolFailed(`The export was answered with ${response.status}: ${text}`);
    }
    const highestMemoryMb = highestMemoryOf(shop.pid);
    if (hashOf(text) !== expected) {
      const lines = text.split('\n').length - 1;
      throw new WrongExport(`The export has ${lines} lines, and not all are as in the database.`);
    }
    if (memoryMb === undefined || highestMemoryMb === undefined) {
      throw new Error('Its memory could not be read.');
    }
    return { memoryMb, highestMemoryMb };
  } catch (error) {
    if (error instanceof WrongExport) throw error;
    // A server that has just been ended is there for a moment yet.
    for (let tries = 0; tries < 20 && isRunning(shop.pid); tries++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!isRunning(shop.pid)) throw await shop.howItEnded();
    throw error instanceof ToolFailed
      ? error
      : new ToolFailed(`The export failed: ${String(error)}`);
  } finally {
    shop.stop();
  }
}

/** If a whole part of a run fails: what each of its measurements would have been, but for those that are finished. */
export const withoutPart = (
  { clients, plan, database }: Pick<PartSetting, 'clients' | 'plan' | 'database'>,
  stepsOf: (client: Client) => PlannedStep[],
  error: unknown,
  finished: readonly Measurement[] = [],
): Measurement[] => {
  const loads = new Set(finished.map(({ load }) => JSON.stringify(load)));
  const isMissing = ({ load }: Measurement) => !loads.has(JSON.stringify(load));
  const all = clients.flatMap((client) =>
    measurementsWithoutFigures(
      client,
      plan,
      database.version,
      client.installError ? notInstalled(client.installError) : missingAfter(error),
      stepsOf(client),
    ),
  );
  return all.filter(isMissing);
};
