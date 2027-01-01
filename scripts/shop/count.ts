/** Counts the queries of each request, as a full measurement does, but without the rest of it. */
import { join } from 'node:path';
import { output } from '../builds.ts';
import { containerOfPostgres } from '../container.ts';
import { main, requireNode, requireOnlyRun } from '../tools.ts';
import { aboutRun } from './about.ts';
import { prepareClients } from './clients.ts';
import { prepareShops } from './database.ts';
import { PLANS } from './plans.ts';
import { measureQueries } from './queries.ts';
import {
  clientNameOf,
  type ForeignText,
  isWayOfOneRequest,
  type Measurement,
  plainTextOf,
  readRun,
  writeRun,
} from './results.ts';
import { countSingleCalls } from './single-calls.ts';
import { tablesWithMachineOf } from './tables.ts';

await main(async () => {
  requireNode();
  await requireOnlyRun();
  const builds = process.argv.slice(2);
  const clients = await prepareClients(builds.length > 0 ? builds : ['latest']);
  const database = await prepareShops(PLANS.full.sizes);
  const about = await aboutRun(clients, containerOfPostgres());
  const measurements: Measurement[] = [];
  const sqlTexts: Record<string, ForeignText> = {};
  for (const client of clients) {
    console.error(client.name);
    for (const count of [measureQueries, countSingleCalls]) {
      const counted = await count(client, PLANS.full, database);
      measurements.push(...counted.measurements);
      Object.assign(sqlTexts, counted.sqlTexts);
    }
  }
  const file = join(output, 'shop-results', `${about.id}-queries.json`);
  writeRun(file, { ...about, sqlTexts, measurements });
  console.log(tablesWithMachineOf(readRun(file)));
  console.error(`The results are in ${file}`);
  const reasonOf = ({ missing, figures }: Measurement) => {
    const details = missing?.details ?? figures?.queries?.recordsNotCounted?.details;
    return details && plainTextOf(details);
  };
  const [failed, ...others] = measurements.filter((each) => reasonOf(each) !== undefined);
  if (failed) {
    throw new Error(
      `The queries of ${1 + others.length} of ${measurements.length} requests, or the records that they returned, could not be counted. The first was "${failed.task.name}"${isWayOfOneRequest(failed.way) ? ` in the way "${failed.way.option}"` : ''} with ${clientNameOf(failed.tool, failed.way, failed.conditions.runtime)}: ${reasonOf(failed)}`,
    );
  }
});
