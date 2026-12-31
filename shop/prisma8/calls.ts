import { and, or } from '@prisma/orm-postgres/orm-client';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import { CATEGORY_PAGE_SIZE, type Calls, CheckoutRefused, newOrderOf } from '../server.ts';
import type { Contract } from './contract.d.ts';
import contractJson from './contract.json' with { type: 'json' };

export const openDatabase = (url: string) =>
  postgres({ contract: contractFromJson<Contract>(contractJson), url });
type Models = ReturnType<typeof openDatabase>['orm']['public'];

export function callsOf(databaseUrl: string): Calls {
  const db = openDatabase(databaseUrl);
  const { CartItem, Customer, Order, Product, Session } = db.orm.public;
  return {
    product: (id) =>
      Product.whereUnique({ id })
        .include('pictures', (pictures) => pictures.orderBy((p) => p.position.asc()))
        .include('reviews', (reviews) => reviews.orderBy((r) => r.id.desc()).limit(5))
        .first(),

    async productsInCategory(id, page) {
      const inCategory = Product.where((p) => p.categories.some({ id }));
      const [products, { total }] = await Promise.all([
        inCategory
          .select('id', 'name', 'priceCents', 'rating', 'reviewCount')
          .include('pictures', (pictures) => pictures.where({ position: 1 }).select('url', 'alt'))
          .orderBy((p) => p.id.desc())
          .offset((page - 1) * CATEGORY_PAGE_SIZE)
          .limit(CATEGORY_PAGE_SIZE)
          .all(),
        inCategory.aggregate((a) => ({ total: a.count() })),
      ]);
      return { products, total };
    },

    session: (token) => Session.whereUnique({ token }).first(),

    async addToCart(cartId, productId) {
      const product = await Product.whereUnique({ id: productId }).select('id').first();
      if (product === null) return null;
      await addOne(db.orm.public, cartId, productId);
      return CartItem.where({ cartId })
        .orderBy((i) => i.productId.asc())
        .include('product', (product) => product.select('name', 'priceCents'))
        .all();
    },

    async myOrders(customerId) {
      const mine = Order.where({ customerId });
      const [orders, { total }] = await Promise.all([
        mine
          .orderBy((o) => o.id.desc())
          .limit(10)
          .include('items', (items) =>
            items
              .select('productId', 'quantity', 'priceCents')
              .orderBy((i) => i.id.asc())
              .include('product', (product) => product.select('name')),
          )
          .all(),
        mine.aggregate((a) => ({ total: a.count() })),
      ]);
      return { orders, total };
    },

    customerList: (after) =>
      Customer.where((c) => c.id.gt(after))
        .orderBy((c) => c.id.asc())
        .limit(50)
        .include('orders', (orders) => orders.orderBy((o) => o.id.desc()).limit(3))
        .all(),

    checkout: (customerId, cartId) =>
      db.transaction(async (tx) => {
        const cart = await tx.orm.public.Cart.where({ id: cartId, customerId })
          // In this order, because two checkouts that change the same products in different orders
          // would wait for each other.
          .include('items', (items) =>
            items
              .orderBy((i) => i.productId.asc())
              .include('product', (product) => product.select('priceCents')),
          )
          .first();
        return placeOrder(tx.orm.public, customerId, cart);
      }),

    async customersWithSpending(after) {
      const customers = await Customer.where((c) => c.id.gt(after))
        .orderBy((c) => c.id.asc())
        .limit(50)
        .include('orders', (orders) =>
          orders.combine({ count: orders.count(), cents: orders.sum('totalCents') }),
        )
        .all();
      // The sum of no orders is null.
      return customers.map(({ orders: { count, cents }, ...customer }) => ({
        ...customer,
        orders: { count, cents: cents ?? 0 },
      }));
    },

    takeOrderToPack: () =>
      db.transaction(async (tx) => {
        const { Order } = tx.orm.public;
        const next = await Order.where({ status: 'open' })
          .orderBy((o) => o.id.asc())
          .forUpdate({ skipLocked: true })
          .first();
        if (next === null) return null;
        return Order.where({ id: next.id }).updateFirst({ status: 'packing' });
      }),

    allOrders: (before) => {
      const latest = Order.orderBy((o) => o.id.desc());
      return (before === undefined ? latest : latest.cursor({ id: before }))
        .limit(20)
        .include('customer', (customer) => customer.select('name', 'email'))
        .all();
    },

    orderWithTrackingNumber: (trackingNumber) => Order.where({ trackingNumber }).first(),
  };
}

/** Puts one more of a product into a cart. */
export async function addOne({ CartItem }: Models, cartId: number, productId: number) {
  // `upsert()` can't add to the quantity that a line has. A checkout may delete the line between
  // these two calls, so they are repeated until one of them has counted the product.
  let counted = 0;
  while (counted === 0) {
    counted = await CartItem.createAndCount([{ cartId, productId, quantity: 1 }], {
      onConflict: 'skip',
    });
    if (counted === 0) {
      counted = await CartItem.where({ cartId, productId }).updateAndCount((i, { fns }) => ({
        quantity: fns.add(i.quantity, 1),
      }));
    }
  }
}

interface CartToOrder {
  readonly id: number;
  readonly items: { productId: number; quantity: number; product: { priceCents: number } | null }[];
}

/** Turns a cart that was read in this transaction into an order. */
export async function placeOrder(
  { CartItem, Order, Product }: Models,
  customerId: number,
  cart: CartToOrder | null,
) {
  if (cart === null || cart.items.length === 0) throw new CheckoutRefused();

  // The types allow for a missing product, because the callback of an `include` could filter it out.
  // This one only selects a column, and the foreign key makes sure that the product exists.
  const lines = cart.items.map(({ product, ...line }) => {
    if (product === null) throw new Error(`There is no product ${line.productId}`);
    return { ...line, product };
  });
  const { totalCents, items } = newOrderOf(lines);
  const order = await Order.create({ customerId, totalCents, items: (i) => i.create(items) });
  for (const { productId, quantity } of items) {
    await Product.where({ id: productId }).updateAndCount((p, { fns }) => ({
      stock: fns.subtract(p.stock, quantity),
    }));
  }
  // Deletes only the lines that were bought, so that one added meanwhile stays in the cart. If a
  // quantity has changed, or another checkout has emptied the cart, fewer lines match, and the
  // error rolls the transaction back.
  const count = await CartItem.where({ cartId: cart.id })
    .where((i) =>
      or(...items.map((item) => and(i.productId.eq(item.productId), i.quantity.eq(item.quantity)))),
    )
    .deleteAndCount();
  if (count < items.length) throw new CheckoutRefused();
  return order;
}
