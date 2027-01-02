import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { output, root } from '../builds.ts';
import { findEngine } from '../container.ts';
import { run } from '../processes.ts';

interface Building {
  /** Such as `the load generator, which downloads Go the first time`. */
  readonly what: string;
  /** What its file is called in `.builds`, before and after the hash of all that it is made from. */
  readonly name: readonly [start: string, end: string];
  readonly image: string;
  /** A folder of this repository, and the files in it that are compiled. */
  readonly source: string;
  readonly files: readonly string[];
  readonly environment?: readonly string[];
  /** Compiles `/source` into the given file. */
  command(file: string): string[];
}

/** Builds a program of our own in a container without network, unless it is there, and returns its path. */
export async function buildInContainer({
  what,
  name: [start, end],
  image,
  source,
  files,
  environment = [],
  command,
}: Building): Promise<string> {
  const folder = join(root, source);
  const hash = createHash('sha256').update(JSON.stringify([image, process.arch, command('')]));
  for (const file of files) hash.update(readFileSync(join(folder, file)));
  const name = `${start}-${hash.digest('hex').slice(0, 12)}${end}`;
  const path = join(output, name);
  if (existsSync(path)) return path;
  console.error(`Building ${what}`);
  mkdirSync(output, { recursive: true });
  const options = [
    ...['--rm', '--network', 'none', '--volume', `${folder}:/source:ro`, '--workdir', '/source'],
    ...['--volume', `${output}:/output`, ...environment.flatMap((each) => ['--env', each])],
  ];
  // Under another name, so that a build that is interrupted leaves no file that the next run would take for a whole one.
  const unfinished = `unfinished-${name}`;
  await run([findEngine(), 'run', ...options, image, ...command(`/output/${unfinished}`)], root);
  renameSync(join(output, unfinished), path);
  return path;
}
