import { mkdirSync, writeFileSync } from 'node:fs';
import { type AddressInfo, connect, createServer } from 'node:net';
import { join } from 'node:path';
import { output, prepareBuilds } from '../builds.ts';
import { prepareReferences, prisma8, type Server, startServer, withCopy } from '../clients.ts';
import { openDatabase, resetRows } from '../database.ts';
import { quantile } from '../report.ts';
import { largest } from '../requests.ts';
import { main, serverCores, shuffled } from '../tools.ts';

// How long a request takes when the database is some milliseconds away. Every message waits for half of the round trip in a proxy.
const ROUND_TRIPS_MS = [10, 1];
const REQUESTS = ['checkout', 'signup'];
const WARM_UP_CALLS = 1500;
const CALLS = 80;

let halfTrip = 0;

async function startProxy(databaseUrl: string): Promise<string> {
  const url = new URL(databaseUrl);
  const target = { host: url.hostname, port: Number(url.port) };
  const proxy = createServer((client) => {
    const upstream = connect(target);
    client.setNoDelay();
    upstream.setNoDelay();
    const later = (action: () => void) =>
      halfTrip === 0 ? action() : setTimeout(action, halfTrip);
    client.on('data', (data) => later(() => upstream.write(data)));
    upstream.on('data', (data) => later(() => client.write(data)));
    client.on('close', () => upstream.destroy());
    upstream.on('close', () => client.destroy());
    client.on('error', () => upstream.destroy());
    upstream.on('error', () => client.destroy());
  });
  await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  url.hostname = '127.0.0.1';
  url.port = String((proxy.address() as AddressInfo).port);
  return url.href;
}

const call = async (server: Server, request: string) => {
  const n = 1 + Math.floor(Math.random() * largest(request));
  const start = performance.now();
  await server.get(`${request}?n=${n}`);
  return performance.now() - start;
};

await main(async () => {
  const { client: database } = await openDatabase();
  const builds = await prepareBuilds(process.argv.slice(2));
  const clients = [...(await prepareReferences()), ...withCopy(builds.map(prisma8))];
  process.env['SHOP_DATABASE_URL'] = await startProxy(process.env['SHOP_DATABASE_URL'] ?? '');
  await resetRows(database);
  const servers: Server[] = [];
  for (const client of clients) servers.push(await startServer(client, serverCores));
  for (const request of REQUESTS) {
    for (const server of servers) {
      for (let i = 0; i < WARM_UP_CALLS; i++) await call(server, request);
    }
  }
  const result: Record<string, Record<string, number>> = {};
  for (const trip of ROUND_TRIPS_MS) {
    halfTrip = trip / 2;
    for (const request of REQUESTS) {
      const times = new Map(servers.map((server) => [server, [] as number[]]));
      for (let i = 0; i < CALLS; i++) {
        for (const server of shuffled(servers)) times.get(server)?.push(await call(server, request));
      }
      result[`${request}, ${trip} ms`] = Object.fromEntries(
        [...times].map(([server, all]) => [server.name, quantile(all, 0.5)]),
      );
    }
  }
  for (const server of servers) server.stop();
  console.table(result);
  mkdirSync(join(output, 'results'), { recursive: true });
  writeFileSync(join(output, 'results', 'far-database.json'), JSON.stringify(result));
  process.exit(0);
});
