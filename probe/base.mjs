import pg from 'pg';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import { readFileSync } from 'node:fs';
export { pg };
export const contract = contractFromJson(JSON.parse(readFileSync('./contract.json', 'utf8')));
export const url = process.env.DATABASE_URL;
export const quiet = { info() {}, warn() {}, error() {} };
export const make = (o = {}) => postgres({ contract, url, verifyContractSignature: false, log: quiet, ...o });
export async function setup() {
  const c = new pg.Client({ connectionString: url }); await c.connect();
  await c.query('DROP TABLE IF EXISTS note, audit, post, "user"; CREATE TABLE "user" (id int primary key, name text not null); CREATE TABLE post (id int primary key, title text not null, "authorId" int not null references "user"); CREATE TABLE audit (id serial primary key, sql text not null)');
  await c.query(`INSERT INTO "user" VALUES (1,'a'),(2,'b'); INSERT INTO post VALUES (1,'p',1),(2,'q',1),(3,'r',2)`); await c.end();
}
export const say = async (name, f) => { let r; try { r = JSON.stringify(await f()); } catch (e) { r = `ERROR ${e?.code ?? ''} ${String(e?.message ?? e).split('\n')[0].slice(0, 130)}`; } process.stdout.write(`- ${name}: ${r}\n`); };
