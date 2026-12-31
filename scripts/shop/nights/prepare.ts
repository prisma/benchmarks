/**
 * Installs all that a night needs, while there is internet: `prepare.ts latest dev`. Then
 * `measure.ts --prepared` measures without any. A build that can't be installed doesn't stop the others.
 */
import { pullPostgres } from '../../container.ts';
import { main, requireNode } from '../../tools.ts';
import { prepareClients, writePreparedClients } from '../clients.ts';
import { prepareLoadGenerator } from '../load.ts';

await main(async () => {
  requireNode();
  pullPostgres();
  await prepareLoadGenerator();
  const clients = await prepareClients(process.argv.slice(2), { keepGoing: true });
  for (const { name, notInstalled } of clients) {
    if (notInstalled) console.error(`${name} could not be installed: ${notInstalled}`);
  }
  writePreparedClients(clients);
});
