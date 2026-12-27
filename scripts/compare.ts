import { writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join } from 'node:path';
import type pg from 'pg';
import { commitAt, output, packagesOf, prepareBuilds, root } from './builds.ts';
import { type Answers, requireAnswers, requireSameData } from './check.ts';
import {
  type Client,
  prepareReferences,
  prisma8,
  REQUEST_TIMEOUT_MS,
  type Server,
  startServer,
  withCopy,
} from './clients.ts';
import { openDatabase, resetRows } from './database.ts';
import { differingPackages } from './lockfiles.ts';
import { prepareOha } from './oha.ts';
import { readOptions } from './options.ts';
import { outputOf } from './processes.ts';
import { machine, type Round, reportOf, saveResult, systemNote } from './report.ts';
import { largest } from './requests.ts';
import {
  loadCores,
  main,
  pinning,
  requireCores,
  requireNode,
  requireOnlyRun,
  serverCores,
  shuffled,
} from './tools.ts';

const CONNECTIONS = 10;
const WARM_UP_MS = 1000;
/** In each round, every client gets this many turns with each request. */
const TURNS = 4;
const SETTLE_MS = 100;
const MEASURE_MS = 500;

const randomUrls = (server: Server, request: string) =>
  Array.from(
    { length: 3000 },
    () => `${server.url}/${request}?n=${1 + Math.floor(Math.random() * largest(request))}`,
  ).join('\n');

/**
 * Sends one server requests for `ms`, waits for its last answers, because the server's CPU time
 * includes them, and returns how many it answered.
 */
async function drive(oha: string, server: Server, request: string, ms: number) {
  const urls = join(output, 'urls');
  writeFileSync(urls, randomUrls(server, request));
  const command = [
    ...[oha, '--no-tui', '--output-format', 'json', '-c', String(CONNECTIONS)],
    ...['-z', `${ms}ms`, '--wait-ongoing-requests-after-deadline'],
    ...['-t', `${REQUEST_TIMEOUT_MS}ms`, '--urls-from-file', urls],
  ];
  const timeout = ms + 3 * REQUEST_TIMEOUT_MS;
  const result = JSON.parse(await outputOf('oha', loadCores, command, { timeout }));
  const { statusCodeDistribution: statuses, errorDistribution: errors } = result;
  if (Object.keys(statuses).join() !== '200' || Object.keys(errors).length > 0) {
    throw server.failure(`answered ${request} with ${JSON.stringify({ statuses, errors })}`);
  }
  return Number(statuses['200']);
}

/**
 * Measures one request: the clients take turns, in a new random order each time, so that whatever
 * else the machine does falls on all of them alike, and none disturbs another.
 */
async function measureRequest(oha: string, servers: Server[], request: string) {
  const sums = new Map(servers.map((server) => [server, { cpu: 0, count: 0 }]));
  for (let turn = 0; turn < TURNS; turn++) {
    for (const [server, sum] of shuffled([...sums])) {
      await drive(oha, server, request, SETTLE_MS);
      const before = Number(await server.get('cpu'));
      sum.count += await drive(oha, server, request, MEASURE_MS);
      sum.cpu += Number(await server.get('cpu')) - before;
    }
  }
  return Object.fromEntries([...sums].map(([{ name }, { cpu, count }]) => [name, cpu / count]));
}

/**
 * Returns the CPU time for each request and client. Afterwards the servers, which have by then answered
 * many calls, still have to answer as expected, because a build that starts to answer wrongly may
 * look fast.
 */
async function measureRound(
  oha: string,
  clients: Client[],
  requests: string[],
  expected: Answers,
  database: pg.Client,
): Promise<Round> {
  const servers: Server[] = [];
  try {
    for (const client of shuffled(clients)) servers.push(await startServer(client, serverCores));
    for (const request of requests) {
      for (const server of servers) await drive(oha, server, request, WARM_UP_MS);
    }
    await resetRows(database);
    const samples: Round = {};
    for (const request of requests) samples[request] = await measureRequest(oha, servers, request);
    for (const server of servers) await requireAnswers(expected, server, database);
    return samples;
  } finally {
    for (const server of servers) server.stop();
  }
}

await main(async () => {
  requireNode();
  const note = systemNote(process.platform);
  if (note) console.error(note);
  const load = loadavg()[0] ?? 0;
  const { builds: names, rounds: count, requests } = readOptions(process.argv.slice(2));
  requireCores();
  await requireOnlyRun();
  // First, because it is what most often fails where the command has not run before.
  const { client: database, about: postgres } = await openDatabase();
  const builds = await prepareBuilds(names);
  const oha = await prepareOha();
  const references = await prepareReferences();
  const expected = await requireSameData([...references, ...builds.map(prisma8)], database);
  console.error(`Checked ${Object.keys(expected).length} answers of each client: all equal`);

  const clients = [...references, ...withCopy(builds.map(prisma8))];
  const packages = Object.fromEntries(builds.map((build) => [build.name, packagesOf(build)]));
  const differing = differingPackages(Object.values(packages)).join(', ') || 'none';
  const about = {
    'This benchmark': `commit ${await commitAt(root).catch(() => 'unknown')} of prisma/benchmarks`,
    ...machine(),
    PostgreSQL: postgres,
    ...Object.fromEntries(
      [...references, ...builds].map(({ name, version, commit }) => [
        name,
        commit === undefined ? version : `Prisma ${version}, commit ${commit} of prisma/orm`,
      ]),
    ),
    ...(builds.length > 1 && { 'Other packages that differ between the builds': differing }),
    Rounds: `${count}; ${pinning}`,
    'Load at the start': load.toFixed(1),
    ...(note && { 'Read this first': note }),
  };
  const rounds: Round[] = [];
  for (let round = 0; round < count; round++) {
    console.error(`Round ${round + 1} of ${count}`);
    await resetRows(database);
    rounds.push(await measureRound(oha, clients, requests, expected, database));
  }
  const result = {
    date: new Date().toISOString(),
    about,
    clients: clients.map(({ name, version, commit }) => ({ name, version, commit })),
    packages,
    rounds,
  };
  console.log(reportOf(result));
  console.error(`\nThe samples of every round are in ${saveResult(result)}`);
});
