import type { Client } from '../clients.ts';
import { GROWN, YOUNG } from '../database.ts';
import {
  clientNameOf,
  FULL_WARM_UP_SECONDS,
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
  otherWayWarmUpSeconds: 1,
  ...{ warmUpSeconds: FULL_WARM_UP_SECONDS, maximumSeconds: 1, trafficSeconds: 1, aloneSeconds: 1 },
};
const clientOf = (build: string, way: Way): Client => ({
  name: clientNameOf({ name: 'Prisma 8', version: build, build }, way, 'Node 1'),
  tool: { name: 'Prisma 8', version: build, build, packages: [] },
  ...{ way, runtime: 'Node 1', command: [] },
});
export const clients: Client[] = [
  clientOf('latest', { role: 'main', code: '' }),
  clientOf('dev', { role: 'main', code: '' }),
  {
    ...clientOf('latest', { role: 'faster option', option: 'prepared queries', code: '' }),
    requestsWithOptionOnlyAlone: ['next order to pack'],
  },
];
export const missing = (reason: Missing['reason'], details = ''): Missing => ({ reason, details });
export const without = (client: Client | undefined, why: Missing) =>
  client ? measurementsWithoutFigures(client, plan, 'PostgreSQL 1', why) : [];
export const measured = (client: Client | undefined): Measurement[] =>
  without(client, missing('not measured')).map(({ missing: _, ...each }) => ({
    ...{ ...each, figures: { perSecond: 1 } },
  }));
export const night = (measurements: Measurement[], start = '2026-01-01T21:00:00.000Z'): Run => ({
  ...{ format: 2, id: '', start, benchmarkCommit: '', databaseSettings: {}, packages: {} },
  databaseContainer: { engine: 'podman 4.9.3', network: 'none' },
  machine: { processor: '', cores: 4, memoryGb: 12, system: '' },
  clientOrder: clients.map(({ name }) => name),
  measurements,
});
