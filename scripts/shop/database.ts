import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
import { root } from '../builds.ts';
import { startPostgres } from '../container.ts';
import { connect, connectWhenReady } from '../database.ts';

const sql = (file: string) => readFileSync(join(root, 'shop', file), 'utf8');

export interface FreshDatabase {
  readonly url: string;
  readonly database: pg.Client;
}

/**
 * Starts PostgreSQL, fills the shop with this many customers and carts, and returns a function that calls `use`
 * with a fresh copy of it, so that every client finds the same rows and the same next ids.
 */
export async function prepareDatabase({ customers, carts }: { customers: number; carts: number }) {
  const url = startPostgres();
  const admin = await connectWhenReady(url);
  const urlOf = (name: string) => Object.assign(new URL(url), { pathname: name }).href;

  await admin.query('create database seeded');
  const seeded = await connect(urlOf('seeded'));
  await seeded.query(sql('schema.sql'));
  await seeded.query(`set shop.customers = ${customers}; set shop.carts = ${carts}`);
  await seeded.query(sql('seed.sql'));
  await seeded.query('vacuum analyze');
  await seeded.end();

  return async function withFreshDatabase<T>(
    use: (fresh: FreshDatabase) => Promise<T>,
  ): Promise<T> {
    await admin.query('drop database if exists shop with (force)');
    await admin.query('create database shop template seeded');
    const database = await connect(urlOf('shop'));
    try {
      return await use({ url: urlOf('shop'), database });
    } finally {
      await database.end();
    }
  };
}
