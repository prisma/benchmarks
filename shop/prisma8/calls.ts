import { and, or } from '@prisma/orm-postgres/orm-client';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import { type Calls, CheckoutRefused, databaseUrl, newOrderOf } from '../server.ts';
import type { Contract } from './contract.d.ts';
import contractJson from './contract.json' with { type: 'json' };

const db = postgres({ contract: contractFromJson<Contract>(contractJson), url: databaseUrl });
const { Customer, Product, Session } = db.orm.public;

export const calls: Calls = {
  product: (id) => Product.whereUnique({ id }).first(),

  session: (token) => Session.whereUnique({ token }).first(),

  customerList: (after) =>
    Customer.where((c) => c.id.gt(after))
      .orderBy((c) => c.id.asc())
      .limit(50)
      .include('orders', (orders) => orders.orderBy((o) => o.id.desc()).limit(3))
      .all(),

  checkout: (customerId, cartId) =>
    db.transaction(async (tx) => {
      const { Cart, CartItem, Order, Product } = tx.orm.public;
      const cart = await Cart.where({ id: cartId, customerId })
        // In this order, because two checkouts that change the same products in different orders
        // would wait for each other.
        .include('items', (items) => items.orderBy((i) => i.productId.asc()).include('product'))
        .first();
      if (cart === null || cart.items.length === 0) throw new CheckoutRefused();

      const { totalCents, items } = newOrderOf(cart.items);
      const order = await Order.create({ customerId, totalCents, items: (i) => i.create(items) });
      for (const { productId, quantity } of items) {
        await Product.where({ id: productId }).updateFirst((p, { fns }) => ({
          stock: fns.subtract(p.stock, quantity),
        }));
      }
      // Deletes only the lines that were bought, so that one added meanwhile stays in the cart. If a
      // quantity has changed, or another checkout has emptied the cart, fewer lines match, and the
      // error rolls the transaction back.
      const count = await CartItem.where({ cartId })
        .where((i) =>
          or(
            ...items.map((item) =>
              and(i.productId.eq(item.productId), i.quantity.eq(item.quantity)),
            ),
          ),
        )
        .deleteAndCount();
      if (count < items.length) throw new CheckoutRefused();
      return order;
    }),
};
