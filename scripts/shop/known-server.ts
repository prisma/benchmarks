/** A server without a database, of which `known.ts` knows how slow it is. */
import http from 'node:http';
import { setTimeout } from 'node:timers/promises';

const [delayMs = 0, cpuMs = 0, stopMs = 0, stopEveryMs = 0] = process.argv.slice(2).map(Number);

function useCpu(ms: number): void {
  const end = performance.now() + ms;
  while (performance.now() < end);
}

process.stdin.resume().on('end', () => process.exit());
if (stopMs > 0) setInterval(() => useCpu(stopMs), stopEveryMs);
const server = http.createServer(async (_, response) => {
  if (delayMs > 0) await setTimeout(delayMs);
  useCpu(cpuMs);
  response.end('{}');
});
server.listen(0, '127.0.0.1', () => {
  const address = server.address();
  if (address !== null && typeof address === 'object') console.log(address.port);
});
