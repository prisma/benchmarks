/** How long a new server needs for its first answer, each time from starting the runtime, with the app in one file. */

import { once } from 'node:events';
import http from 'node:http';
import { start } from '../processes.ts';
import { shuffled } from '../tools.ts';
import { type Client, type Limits, LONGEST_ERROR, ToolFailed, watchMemoryOf } from './clients.ts';
import { notInstalled, type PartSetting, requestNamed } from './memory.ts';
import { type Measurement, type Missing, plainTextOf } from './results.ts';
import { withMemoryLimit } from './server-slice.ts';
import { describe, missingAfter, type PlannedStep } from './steps.ts';

export const coldStartStep: PlannedStep = {
  ...{ step: 'cold start', shopName: 'grown', requests: [requestNamed('cold start')] },
  ...{ load: { atOnce: 1 }, seconds: 0, roundTripMs: 1 },
};

const TIMEOUT_MS = 60_000;

/** Less than `fetch` does for a first request. */
async function get(url: string): Promise<{ status: number | undefined; body: string }> {
  const request = http.get(url, { agent: false });
  const [response] = (await once(request, 'response')) as [http.IncomingMessage];
  let body = '';
  for await (const part of response.setEncoding('utf8')) body += part;
  return { status: response.statusCode, body };
}

/** The ms until the whole answer was there. */
export async function timeOfColdStart(
  { name, command }: { readonly name: string; readonly command: readonly string[] },
  product: number,
  limits: Limits,
): Promise<number> {
  const errorOf = await watchMemoryOf(limits);
  // Making the control group isn't a part of the start, so a shell waits in it until the clock runs, and then becomes
  // the runtime.
  const waiting = ['sh', '-c', 'echo ready; read -r _; exec "$@"', 'sh', ...command];
  const program = start(name, limits.cores, [...withMemoryLimit(limits.memoryGb), ...waiting]);
  // If it is gone already, its end says so.
  program.stdin.on('error', () => {});
  const ended = program.ended.then((how = 'ended by itself') => {
    const message = program.failure(how).message.slice(-LONGEST_ERROR);
    return Promise.reject(errorOf(how, message));
  });
  ended.catch(() => {});
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ToolFailed(`${name} did not answer in time`)), TIMEOUT_MS);
  });
  let printed = '';
  let onLine = () => {};
  program.stdout.on('data', (data) => {
    printed += data;
    onLine();
  });
  const printedLine = (line: RegExp) =>
    new Promise<string>((resolve) => {
      onLine = () => {
        const found = line.exec(printed)?.[1];
        if (found !== undefined) resolve(found);
      };
      onLine();
    });
  const answered = async () => {
    await printedLine(/^(ready)\n/m);
    const began = performance.now();
    program.stdin.write('\n');
    const port = await printedLine(/^(\d+)\n/m);
    const { status, body } = await get(`http://127.0.0.1:${port}/products/${product}`);
    const ms = performance.now() - began;
    if (status !== 200 || JSON.parse(body).id !== product) {
      throw new ToolFailed(`The first answer had the status ${status}: ${body.slice(0, 1000)}`);
    }
    return Math.round(ms * 10) / 10;
  };
  try {
    return await Promise.race([answered(), ended, late]);
  } finally {
    clearTimeout(timer);
    program.stop();
    // The next one starts on the same core.
    await program.ended;
  }
}

const problemOf = ({ installError, bundle }: Client): Missing | undefined => {
  if (installError) return notInstalled(installError);
  if (bundle === undefined) return missingAfter(new Error('The app was not bundled.'));
  return 'error' in bundle ? notInstalled(`It could not be bundled: ${bundle.error}`) : undefined;
};

/** In rounds, each with every client in a random order, so that a slow moment of the machine hits all alike. */
export async function measureColdStarts({
  clients,
  database,
  limits,
  plan,
}: PartSetting): Promise<Measurement[]> {
  const all = clients.map((client) => ({
    client,
    about: describe(coldStartStep, { atOnce: 1 }, client, plan, database.version)[0],
    firstAnswersMs: [] as number[],
    missing: problemOf(client),
  }));
  const began = new Date().toISOString();
  await database.shops.grown(async ({ url, size }) => {
    database.network.setRoundTrip(1);
    process.env['SHOP_DATABASE_URL'] = url;
    // The first round reads the files from the disk and isn't counted, because only chance says what is in memory already.
    for (let round = 0; round <= plan.coldStarts; round++) {
      for (const one of shuffled(all)) {
        const { client, firstAnswersMs } = one;
        if (one.missing || !client.bundle || 'error' in client.bundle) continue;
        try {
          const { command } = client.bundle;
          const product = size.largeCategory + 1 + round;
          const ms = await timeOfColdStart({ name: client.name, command }, product, limits);
          if (round > 0) firstAnswersMs.push(ms);
        } catch (error) {
          one.missing = missingAfter(error);
          console.error(`  ${client.name}: ${plainTextOf(one.missing.details)}`);
        }
      }
    }
  });
  return all.map(({ about, firstAnswersMs, missing }) =>
    missing ? { ...about, missing } : { ...about, start: began, figures: { firstAnswersMs } },
  );
}
