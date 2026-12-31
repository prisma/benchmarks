import type { Client } from '../clients.ts';
import { YOUNG } from '../database.ts';
import { FULL_WARM_UP_SECONDS, type Measurement, type Missing, type Run } from '../results.ts';
import { measurementsWithoutFigures } from '../steps.ts';

/** Nights for the tests, with two builds on one runtime. */
export const plan = {
  size: { ...YOUNG, openCarts: 1, cartsToCheckOut: 1, openOrders: 1 },
  ...{ warmUpSeconds: FULL_WARM_UP_SECONDS, maximumSeconds: 1, trafficSeconds: 1, aloneSeconds: 1 },
};
export const clients: Client[] = ['latest', 'dev'].map((build) => ({
  name: `Prisma ${build} on Node 1`,
  tool: { name: 'Prisma 8', version: build, build, code: '', packages: [] },
  runtime: 'Node 1',
  command: [],
}));
export const missing = (reason: Missing['reason'], details = ''): Missing => ({ reason, details });
export const without = (client: Client | undefined, why: Missing) =>
  client ? measurementsWithoutFigures(client, plan, 'PostgreSQL 1', why) : [];
export const measured = (client: Client | undefined): Measurement[] =>
  without(client, missing('not measured')).map(({ missing: _, ...each }) => ({
    ...{ ...each, figures: { perSecond: 1 } },
  }));
export const night = (measurements: Measurement[], start = '2026-01-01T21:00:00.000Z'): Run => ({
  ...{ format: 1, id: '', start, benchmarkCommit: '', databaseSettings: {}, packages: {} },
  databaseContainer: { engine: 'podman 4.9.3', network: 'slirp4netns' },
  machine: { processor: '', cores: 4, memoryGb: 12, system: '' },
  clientOrder: clients.map(({ name }) => name),
  measurements,
});
