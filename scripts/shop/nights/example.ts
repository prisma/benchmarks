import type { Client } from '../clients.ts';
import { GROWN, YOUNG } from '../database.ts';
import {
  clientNameOf,
  FULL_WARM_UP_SECONDS,
  foreignText,
  type Measurement,
  type Missing,
  type Run,
  type Way,
} from '../results.ts';
import { measurementsWithoutFigures } from '../steps.ts';

const size = { openCarts: 1, cartsToCheckOut: 1, openOrders: 1 };
/** Nights for the tests, with two builds on one runtime, the first also with its faster option. */
export const plan = {
  sizes: { young: { ...YOUNG, ...size }, grown: { ...GROWN, ...size } },
  youngWarmUpSeconds: 1,
  aloneWarmUpSeconds: 1,
  ...{
    caseWarmUpSeconds: 1,
    shareOfWarmUpRequests: 1,
    caseAnswers: 50,
    manyCaseAnswers: 50,
    paymentSeconds: 1,
    ...{ memoryLittleSeconds: 1, memorySteadySeconds: 1, memoryEverySeconds: 1, coldStarts: 1 },
    singleWarmUpSeconds: 1,
    singleSeconds: 1,
  },
  ...{ warmUpSeconds: FULL_WARM_UP_SECONDS, maximumSeconds: 1, trafficSeconds: 1, aloneSeconds: 1 },
};
const VERSIONS = { latest: '8.0.1', dev: '8.1.0-dev.1' };
const RUNTIME = 'Node 24.0.0';
const clientOf = (build: keyof typeof VERSIONS, about: Omit<Way, 'code'>): Client => {
  const tool = { name: 'Prisma 8' as const, version: VERSIONS[build], build };
  const way = { ...about, code: 'shop/prisma8/calls.ts' };
  return {
    name: clientNameOf(tool, way, RUNTIME),
    tool: { ...tool, packages: [] },
    ...{ way, runtime: RUNTIME, command: [] },
    slowQueries: { slowWaysIn: 'shop/prisma8/slow-ways.ts' },
    ...(about.role === 'main' && { singleCalls: { command: [] } }),
  };
};
export const clients: Client[] = [
  clientOf('latest', { role: 'main' }),
  clientOf('dev', { role: 'main' }),
  {
    ...clientOf('latest', { role: 'faster option', option: 'prepared queries' }),
    requestsWithOptionOnlyAlone: ['next order to pack'],
  },
];
export const missing = (reason: Missing['reason'], details = ''): Missing => ({
  reason,
  details: foreignText(details),
});
export const without = (client: Client | undefined, why: Missing) =>
  client ? measurementsWithoutFigures(client, plan, 'PostgreSQL 18.7', why) : [];
export const measured = (client: Client | undefined): Measurement[] =>
  without(client, missing('not measured')).map(({ missing: _, ...each }) => ({
    ...{ ...each, figures: { perSecond: 1 } },
  }));
export const night = (measurements: Measurement[], start = '2026-01-01T21:00:00.000Z'): Run => ({
  ...{ format: 2, id: start.replace(/[:.]/g, '-'), start, benchmarkCommit: '0'.repeat(40) },
  ...{ databaseSettings: {}, packages: {} },
  databaseContainer: { engine: 'podman 4.9.3', network: 'none' },
  machine: { processor: foreignText('x'), cores: 4, memoryGb: 12, system: foreignText('Linux') },
  clientOrder: clients.map(({ name }) => name),
  measurements,
});
