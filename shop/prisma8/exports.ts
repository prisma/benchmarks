import { EXPORT_PAGE_SIZE, type Exports } from '../server.ts';
import type { openDatabase } from './calls.ts';

/** The ways to read many rows. Each is the only one that its server does. */
export function exportsOf(db: ReturnType<typeof openDatabase>): Record<string, Exports> {
  const { OrderItem } = db.orm.public;
  const inALoop: Exports = {
    // Without `await`, which would make an array of it.
    orderItems: (count) =>
      OrderItem.orderBy((i) => i.id.asc())
        .limit(count)
        .all(),
  };
  return {
    'all-at-once': {
      async *orderItems(count) {
        yield* await OrderItem.orderBy((i) => i.id.asc())
          .limit(count)
          .all();
      },
    },

    'in-a-loop': inALoop,
    // The same code, on a server whose client has the option `cursor` (see exports-app.ts).
    'with-cursor': inALoop,

    'page-by-page': {
      async *orderItems(count) {
        let last = 0;
        for (let left = count; left > 0; left -= EXPORT_PAGE_SIZE) {
          const items = await OrderItem.orderBy((i) => i.id.asc())
            .cursor({ id: last })
            .limit(Math.min(left, EXPORT_PAGE_SIZE))
            .all();
          yield* items;
          if (items.length < EXPORT_PAGE_SIZE) return;
          last = items.at(-1)?.id ?? last;
        }
      },
    },
  };
}
