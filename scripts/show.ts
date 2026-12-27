import { readFileSync } from 'node:fs';
import { reportOf } from './report.ts';
import { main } from './tools.ts';

await main(async () => {
  const [file] = process.argv.slice(2);
  if (file === undefined) throw new Error('Usage: pnpm show <file with the samples of a run>');
  console.log(reportOf(JSON.parse(readFileSync(file, 'utf8'))));
});
