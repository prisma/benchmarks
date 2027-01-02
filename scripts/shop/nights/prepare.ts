/**
 * Installs all that a night needs, while there is internet: `prepare.ts latest dev`. Then
 * `measure.ts --offline` measures without any. A build that can't be installed doesn't stop the others.
 */
import { pullPostgres } from '../../container.ts';
import { main, requireNode } from '../../tools.ts';
import { bundleClients, prepareClients, writePreparedClients } from '../clients.ts';
import { prepareLoadGenerator } from '../load.ts';
import { toolNameOf } from '../results.ts';
import { prepareWalDelay } from '../wal-delay.ts';

await main(async () => {
  requireNode();
  pullPostgres();
  await prepareLoadGenerator();
  await prepareWalDelay();
  const clients = await bundleClients(
    await prepareClients(process.argv.slice(2), { keepGoing: true }),
  );
  const failed = new Map(clients.map(({ tool, installError }) => [toolNameOf(tool), installError]));
  for (const [name, error] of failed) {
    if (error) console.error(`${name} could not be installed, so it is left out: ${error}`);
  }
  writePreparedClients(clients);
});
