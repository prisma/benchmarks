import { keepBuild, prepareBuilds } from './builds.ts';
import { main, requireOnlyRun } from './tools.ts';

await main(async () => {
  const [name = '', path = ''] = process.argv.slice(2);
  await requireOnlyRun();
  await keepBuild(name, path);
  // A build that can't be installed is noticed now, and not when it is needed.
  await prepareBuilds([name]);
  console.error(`Kept. Compare the checkout with it: pnpm compare ${name} ${path}`);
});
