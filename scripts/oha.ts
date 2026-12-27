import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { output } from './builds.ts';

const VERSION = '1.17.0';
/** The SHA-256 of each released program, by Node's names of the system and the processor. */
const RELEASED: Record<string, [file: string, sha256: string]> = {
  'linux-x64': [
    'oha-linux-amd64',
    '85c6eb98066b8c8bd513b2dd96fafd8f9863249ea653606bae1ca2e3a75c43d2',
  ],
  'linux-arm64': [
    'oha-linux-arm64',
    '0b360c858f6277a5fca691d38adbd2dbc8c344d049ddf1a12fee8a762351ea24',
  ],
  'darwin-x64': [
    'oha-macos-amd64',
    'c372c87b3273d60aeeb0516f026672bdbcf234638e06ce43a752142c54651ca3',
  ],
  'darwin-arm64': [
    'oha-macos-arm64',
    '2c58f2bac11ae23a12f6188a6723fd1882fa82f73d9874c2141eb78c222752c7',
  ],
};

export function requireChecksum(program: Uint8Array, expected: string, source: string): void {
  const actual = createHash('sha256').update(program).digest('hex');
  if (actual !== expected) {
    throw new Error(`${source} has the SHA-256 ${actual}, and not ${expected}, so it is not used.`);
  }
}

/** Downloads `oha`, which sends the requests, unless it is there, and returns its path. */
export async function prepareOha(): Promise<string> {
  const system = `${process.platform}-${process.arch}`;
  const [file, sha256] = RELEASED[system] ?? [];
  if (file === undefined || sha256 === undefined) {
    throw new Error(
      `The benchmark runs on Linux and macOS, on x64 and arm64, and not on ${system}.`,
    );
  }
  const path = join(output, `oha-${VERSION}`);
  if (existsSync(path)) {
    requireChecksum(readFileSync(path), sha256, path);
    return path;
  }
  const url = `https://github.com/hatoo/oha/releases/download/v${VERSION}/${file}`;
  console.error(`Downloading ${url}`);
  const response = await fetch(url, { signal: AbortSignal.timeout(5 * 60_000) }).catch((error) => {
    throw new Error(`Could not download ${url}: ${error.message}`);
  });
  if (!response.ok) throw new Error(`Could not download ${url}: status ${response.status}`);
  const program = new Uint8Array(await response.arrayBuffer());
  requireChecksum(program, sha256, url);
  mkdirSync(output, { recursive: true });
  writeFileSync(`${path}.new`, program, { mode: 0o755 });
  renameSync(`${path}.new`, path);
  return path;
}
