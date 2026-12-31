import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { output, root } from '../builds.ts';
import { findEngine } from '../container.ts';
import { run, start } from '../processes.ts';
import { REQUEST_TIMEOUT_SECONDS } from './clients.ts';
import type { Samples } from './pauses.ts';
import type { DueRequest, Load } from './traffic.ts';

const GO =
  'docker.io/library/golang:1.27.5-alpine@sha256:8a75a689dd0c842764e6df05ff6d8a06fd2c2824f3668352f747bef28e6b39fa';
const source = join(root, 'scripts/shop/load');

/** Builds the load generator in a container without network, unless it is there, and returns its path. */
export async function prepareLoadGenerator(): Promise<string> {
  const hash = createHash('sha256').update(GO);
  for (const file of ['go.mod', 'main.go']) hash.update(readFileSync(join(source, file)));
  const name = `load-${hash.digest('hex').slice(0, 12)}`;
  const path = join(output, name);
  if (existsSync(path)) return path;
  console.error('Building the load generator, which downloads Go the first time');
  mkdirSync(output, { recursive: true });
  const options = [
    ...['--rm', '--network', 'none', '--volume', `${source}:/source:ro`, '--workdir', '/source'],
    ...['--volume', `${output}:/output`, '--env', 'CGO_ENABLED=0', '--env', 'GOTELEMETRY=off'],
  ];
  await run([findEngine(), 'run', ...options, GO, 'go', 'build', '-o', `/output/${name}`], root);
  return path;
}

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
  const timeout = (seconds + 60) * 1000;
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
