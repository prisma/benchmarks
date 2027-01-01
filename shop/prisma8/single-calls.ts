import type { SingleCalls } from '../caller.ts';
import type { openDatabase } from './calls.ts';

/** Calls that are only measured by themselves, without the web server. */
export function singleCallsOf(db: ReturnType<typeof openDatabase>): SingleCalls {
  const { Customer, Order, Product } = db.orm.public;
  return {
    customer: (id) => Customer.whereUnique({ id }).first(),

    customers: (after, limit) =>
      Customer.where((c) => c.id.gt(after))
        .orderBy((c) => c.id.asc())
        .limit(limit)
        .all(),

    latestOrderOfEach: (after) =>
      Order.where((o) => o.customerId.gt(after))
        .where((o) => o.customerId.lte(after + 50))
        .orderBy([(o) => o.customerId.asc(), (o) => o.id.desc()])
        .distinctOn('customerId')
        .all(),

    createProduct: (product) => Product.create(product),

    changePrice: (id, priceCents) => Product.where({ id }).updateFirst({ priceCents }),

    storePriceLine: ({ sku, name, description, priceCents }) =>
      Product.upsert({
        create: { sku, name, description, priceCents, stock: 0, attributes: {} },
        update: { name, priceCents },
        conflictOn: ['sku'],
      }),

    deleteProduct: (sku) => Product.where({ sku }).deleteFirst(),
  };
}
