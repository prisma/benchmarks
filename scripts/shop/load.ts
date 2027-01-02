import { Readable } from 'node:stream';
import { start } from '../processes.ts';
import { REQUEST_TIMEOUT_SECONDS } from './clients.ts';
import { buildInContainer } from './container-build.ts';
import type { Samples } from './pauses.ts';
import type { DueRequest, Load } from './traffic.ts';

const GO =
  'docker.io/library/golang:1.27.5-alpine@sha256:8a75a689dd0c842764e6df05ff6d8a06fd2c2824f3668352f747bef28e6b39fa';

/** Builds the load generator, unless it is there, and returns its path. */
export const prepareLoadGenerator = (): Promise<string> =>
  buildInContainer({
    what: 'the load generator, which downloads Go the first time',
    ...{ name: ['load', ''], image: GO, source: 'scripts/shop/load', files: ['go.mod', 'main.go'] },
    environment: ['CGO_ENABLED=0', 'GOTELEMETRY=off'],
    command: (file) => ['go', 'build', '-o', file],
  });

export interface LoadResult extends Samples {
  /** Unix time in ms. */
  readonly start: number;
  readonly sent: number[];
  /** The kind of each request that failed. */
  readonly failedKinds: number[];
  readonly firstFailure: string;
  readonly generatorCpuMs: number;
}

function* linesOf(traffic: Iterable<DueRequest>): Generator<string> {
  let lines = '';
  let count = 0;
  for (const { due, kind, request } of traffic) {
    const { status, method, path, token = '' } = request;
    lines += `${[due, kind, status, method, path, token].join('\t')}\n`;
    if (++count % 100 === 0) {
      yield lines;
      lines = '';
    }
  }
  yield lines;
}

export async function send(
  generator: string,
  cores: number[],
  url: string,
  traffic: Iterable<DueRequest>,
  load: Load,
  seconds: number,
): Promise<LoadResult> {
  const options =
    'atOnce' in load ? ['-at-once', String(load.atOnce), '-seconds', String(seconds)] : [];
  const requestTimeout = ['-timeout', String(REQUEST_TIMEOUT_SECONDS)];
  // Node takes only whole ms, and the seconds can be a fraction.
  const timeout = Math.ceil((seconds + 60) * 1000);
  const program = start(
    'The load generator',
    cores,
    [generator, '-url', url, ...requestTimeout, ...options],
    {
      timeout,
    },
  );
  let problem: Error | undefined;
  const lines = Readable.from(linesOf(traffic));
  lines.on('error', (error) => {
    problem = error;
    program.stop();
  });
  // No failure: if some requests are always under way, the traffic is endless, and the generator ends before it.
  program.stdin.on('error', () => lines.destroy());
  lines.pipe(program.stdin);
  const chunks: Buffer[] = [];
  program.stdout.on('data', (chunk) => chunks.push(chunk));
  const ended = await program.ended;
  lines.destroy();
  if (problem) throw problem;
  if (ended !== undefined) throw program.failure(ended);
  return JSON.parse(Buffer.concat(chunks).toString());
}
