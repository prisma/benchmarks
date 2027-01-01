import { main } from '../tools.ts';
import { readRun } from './results.ts';
import { tablesWithMachineOf } from './tables.ts';

await main(async () => {
  const [file] = process.argv.slice(2);
  if (file === undefined) throw new Error('Usage: pnpm shop:show <file of results>');
  console.log(tablesWithMachineOf(readRun(file)));
});
