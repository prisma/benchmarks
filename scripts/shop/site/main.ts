import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { main } from '../../tools.ts';
import { Answers } from './answer.ts';
import { markdownOf } from './markdown.ts';
import { readNights } from './nights.ts';
import { datesOfBuilds, gitFiles, readSql } from './sources.ts';
import { addressFrom } from './views.ts';

await main(async () => {
  const [folder, text, output = '.builds/shop-answers'] = process.argv.slice(2);
  if (folder === undefined || text === undefined) {
    throw new Error(
      'Usage: pnpm shop:answer <folder with the results of the nights> <address, such as /orm/checkout/postgresql/newest/node/alone> [folder for the answer]',
    );
  }
  const address = addressFrom(text);
  const nights = readNights(folder);
  const newest = nights.at(-1);
  if (newest === undefined) throw new Error(`There are no results of a whole night in ${folder}.`);
  const date = address.night === 'newest' ? newest.date : address.night;
  const answers = new Answers(nights, date, {
    fileAt: gitFiles(),
    sql: readSql(),
    builtOn: await datesOfBuilds(Answers.commitsOfBuilds(nights, date)),
  });
  const answer = answers.answer(address);
  const file = join(output, answer.address);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.json`, `${JSON.stringify(answer, null, 2)}\n`);
  writeFileSync(`${file}.md`, markdownOf(answer));
  console.log(`${file}.json\n${file}.md`);
});
