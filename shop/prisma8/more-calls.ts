import { and, type CreateInput, or } from '@prisma/orm-postgres/orm-client';
import { CheckoutRefused, type MoreCalls, newOrderOf, PaymentRefused } from '../server.ts';
import type { openDatabase } from './calls.ts';
import type { Contract } from './contract.d.ts';

type Database = ReturnType<typeof openDatabase>;
/** Without this name for the result of `map`, TypeScript finds no type for the callback that creates the items. */
type OrderOfNewCustomer = Omit<CreateInput<Contract, 'Order', 'public'>, 'customerId'>;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Creates the order of a cart, takes its products out of the stock, and empties the cart. */
export async function placeOrder(
  tx: Transaction,
  customerId: number,
  cartId: number,
  status: 'unpaid' | 'open',
) {
  const { Cart, CartItem, Order, Product } = tx.orm.public;
  const cart = await Cart.where({ id: cartId, customerId })
    // In this order, because two checkouts that change the same products in different orders would wait for each
    // other.
    .include('items', (items) =>
      items
        .orderBy((i) => i.productId.asc())
        .include('product', (product) => product.select('priceCents')),
    )
    .first();
  if (cart === null || cart.items.length === 0) throw new CheckoutRefused();
  const lines = cart.items.map(({ product, ...line }) => {
    if (product === null) throw new Error(`There is no product ${line.productId}`);
    return { ...line, product };
  });
  const { totalCents, items } = newOrderOf(lines);
  const order = await Order.create({
    ...{ customerId, status, totalCents },
    items: (i) => i.create(items),
  });
  for (const { productId, quantity } of items) {
    await Product.where({ id: productId }).updateAndCount((p, { fns }) => ({
      stock: fns.subtract(p.stock, quantity),
    }));
  }
  // Only the lines that were bought. If one has changed meanwhile, or is gone, the checkout is refused.
  const count = await CartItem.where({ cartId })
    .where((i) =>
      or(...items.map((item) => and(i.productId.eq(item.productId), i.quantity.eq(item.quantity)))),
    )
    .deleteAndCount();
  if (count < items.length) throw new CheckoutRefused();
  return { order, items };
}

/** The tasks that the shop has only for a pattern that makes an app slow. */
export function moreCallsOf(db: Database): MoreCalls {
  const { Customer, Order, Product } = db.orm.public;
  return {
    addProducts: (products) => Product.createAndCount(products),

    loadPriceList: (lines) =>
      db.transaction(async (tx) => {
        for (const { sku, name, description, priceCents } of lines) {
          await tx.orm.public.Product.upsert({
            create: { sku, name, description, priceCents, stock: 0, attributes: {} },
            update: { name, priceCents },
            conflictOn: ['sku'],
          });
        }
        return lines.length;
      }),

    importCustomer: ({ orders, ...customer }) =>
      Customer.create({
        ...customer,
        orders: (o) =>
          o.create(
            orders.map(
              ({ items, ...order }): OrderOfNewCustomer => ({
                ...order,
                items: (i) => i.create(items),
              }),
            ),
          ),
      }),

    /** The column has to be a `timestamptz`. With a `timestamp`, the days would depend on the time zone of the session. */
    salesByDay: (from, until) =>
      db.query(
        db.sql.public.Order.select('day', (o, fns) =>
          fns.raw`to_char(${o.placedAt} at time zone 'UTC', 'YYYY-MM-DD')`.returns('pg/text@1'),
        )
          .select('count', (_, fns) => fns.count())
          .select('salesCents', (o, fns) => fns.sum(o.totalCents))
          .where((o, fns) => fns.and(fns.gte(o.placedAt, from), fns.lt(o.placedAt, until)))
          .groupBy('day')
          .orderBy('day')
          .build(),
      ),

    /**
     * Reserves the products, then asks for the payment, and then confirms the order, or cancels it and puts its lines back
     * into the cart. So no connection waits for the payment service, and nobody pays for what is sold out.
     *
     * An order stays unpaid if the app stops in between, or if the call of the payment service fails or never answers. The
     * payment may have gone through then. So a real app first asks the service about such orders. It confirms those that
     * are paid, and cancels only those of which the service says that they aren't.
     */
    async checkoutWithPayment(customerId, cartId, pay) {
      const { order, items } = await db.transaction((tx) =>
        placeOrder(tx, customerId, cartId, 'unpaid'),
      );
      const unpaid = { id: order.id, status: 'unpaid' };
      if (!(await pay(order.totalCents))) {
        await db.transaction(async (tx) => {
          const count = await tx.orm.public.Order.where(unpaid).updateAndCount({
            status: 'cancelled',
          });
          if (count === 0) return;
          for (const { productId, quantity } of items) {
            await tx.orm.public.Product.where({ id: productId }).updateAndCount((p, { fns }) => ({
              stock: fns.add(p.stock, quantity),
            }));
            // Without a change, so that what the customer has put into the cart meanwhile stays.
            await tx.orm.public.CartItem.upsert({
              create: { cartId, productId, quantity },
              update: {},
            });
          }
        });
        throw new PaymentRefused();
      }
      const paid = await Order.where(unpaid).updateFirst({ status: 'open' });
      if (paid === null)
        throw new Error(`The order ${order.id} was paid, and is not unpaid any more`);
      return paid;
    },
  };
}
