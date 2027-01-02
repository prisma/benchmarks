import type pg from 'pg';
import { EXPORT_PAGE_SIZE, type Exports } from '../server.ts';

/** The ways to read many rows. Each is the only one that its server does. */
export const exportsOf = (pool: pg.Pool): Record<string, Exports> => ({
  'all-at-once': {
    async *orderItems(count) {
      const { rows } = await pool.query('select * from "OrderItem" order by id limit $1', [count]);
      yield* rows;
    },
  },

  'page-by-page': {
    async *orderItems(count) {
      let last = 0;
      for (let left = count; left > 0; left -= EXPORT_PAGE_SIZE) {
        const { rows } = await pool.query(
          'select * from "OrderItem" where id > $1 order by id limit $2',
          [last, Math.min(left, EXPORT_PAGE_SIZE)],
        );
        yield* rows;
        if (rows.length < EXPORT_PAGE_SIZE) return;
        last = rows.at(-1).id;
      }
    },
  },
});
