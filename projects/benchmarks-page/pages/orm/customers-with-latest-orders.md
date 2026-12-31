---
address: /orm/customers-with-latest-orders
section: Benchmarks
search-title: "Latest related records of each row: query speed"
for: Nora, who chooses a database tool for a new app. Daniel comes here from Upgrading, Marta and Priya by a link
question: 1, for a query like hers. 4 and 10
promise: You know which index keeps a list with the latest few of each row fast, and what it costs without
missing: Figures from the shop, on Node and on Bun: with 95th percentile, at 10, 100, 200 and 400 requests per second and at the maximum. Where the time goes. Prepared queries. The results by release
---

# Latest related records of each row

<!-- in-the-shop: a line with a small picture of the screen. It leads to the place on the page of the app -->

**A list with the latest few of each.** [In our example shop: Look through customers](../example-app.md#customers)

**Load a list with the latest few records of each row, and add the index that keeps it fast.**

Each customer needs a limit of their own. Without an index on the customer, the list takes 693 ms on Prisma 8. In a new app, Prisma 8 creates this index, and the list takes 9.6 ms. An upgrade from Prisma 7 adds none. With the order id in the index, too, it takes 5.8 ms, and stays as fast for customers with 1,000 orders.

<!-- actions -->

- [Add the index](#code)
- [Read how `include` works ↗](https://www.prisma.io/docs/orm/fundamentals/relations-and-joins#one-to-many)

<!-- /actions -->

<!-- part: slow -->

<!-- switch: charts of response time, one at a time. Shows first the one that proves the opening, here the index. A second switch, Node.js or Bun, holds for all of them -->

**Index and amount of data**

<!-- chart: three groups of bars, one for each column. The first group has a scale of its own, with a break that one sees, because its bars are up to about 100 times as long -->

**Median response time by the index, 50 orders each on average**

| | No index on the relation | Index on the customer | Index on customer and order id |
| --- | ---: | ---: | ---: |
| Prisma 8 | 693 ms | 9.6 ms | 5.8 ms |
| Prisma 7 | 36 ms | 16 ms | 15 ms |
| Prisma 7 with its preview feature `relationJoins` | 584 ms | 14 ms | 4.8 ms |
| SQL without an ORM | 68 ms | 7.4 ms | 3.5 ms |

**Median response time by the index, 1,000 orders each**

| | No index on the relation | Index on the customer | Index on customer and order id |
| --- | ---: | ---: | ---: |
| Prisma 8 | 18 ms | 51 ms | 5.6 ms |
| Prisma 7 | 101 ms | 112 ms | 125 ms |
| Prisma 7 with its preview feature `relationJoins` | 11 ms | 194 ms | 5.6 ms |
| SQL without an ORM | 13 ms | 55 ms | 3.9 ms |

**Your schema, and Prisma 8:** without an index, Prisma 8 searches the orders once for each customer, and Prisma 7 once for all of them. That Prisma 8 is fast without one for customers with 1,000 orders is luck: PostgreSQL reads the orders backwards, and soon finds three of each.

**Prisma 7:** by default, it also fetches all orders into the app, so the better index helps it little.

**Your data can change the result.** In another table, customers had 1,000 orders on average, and one in ten had none. With the index on the customer, Prisma 8 took 256 to 306 ms there, and Prisma 7 89 to 100. With the order id in the index, Prisma 8 took 6.

<!-- sign: calls -->
<details><summary>Try, not the shop: single calls on a shared machine</summary>

Median of calls one after the other, with a 2.5 ms network round trip to the database, on a machine that others used at the same time. The orders of all customers lie mixed in the table, as they come in over time. Prisma 8.0.1 and 7.10.1, PostgreSQL 18, December 2026. In the first two tables, 10,000 customers have 50 orders each on average, and 50 more have 1,000 each. Without an index, only 12 calls. SQL without an ORM searches the orders once for each customer, as Prisma 8 does. Only for 50 orders each without an index do we show a statement that reads those of all customers at once, because the other took 684 ms. The shop will measure the same, and these figures can still change.

</details>

<!-- /chart -->

**Busy server**

<!-- chart: response time over the load, a line for each tool, the 95th percentile as a lighter area above it, and the maximum as the end of the line. Empty for now -->

**Median and 95th percentile by requests per second, up to the maximum throughput**

Not measured yet for this query. For ten kinds of requests together, and with almost no code of its own, a server answers [about half as many as on Prisma 7](under-load.md).

<!-- /chart -->

**Bun**

Not measured yet.

<!-- /switch -->

<!-- part: code -->

## Put the limit inside `include`, and the sort column into the index

`include` loads related records in the same call. Without the limit, it loads all of them. If your latest go by a date, put the date in place of the order id, in the call and in the index. `after` is the last id of the page before.

<!-- switch: the code of each tool. Shows first: Prisma 8 -->

**Prisma 8**

```ts
await db.orm.public.Customer
  .where((c) => c.id.gt(after))
  .orderBy((c) => c.id.asc())
  .limit(50)
  .include('orders', (orders) => orders.orderBy((o) => o.id.desc()).limit(3))
  .all();
```

**Prisma 7**

```ts
await prisma.customer.findMany({
  where: { id: { gt: after } },
  orderBy: { id: 'asc' },
  take: 50,
  include: { orders: { orderBy: { id: 'desc' }, take: 3 } },
});
```

**SQL**

```sql
select c.*, latest.orders
from (select * from "Customer" where id > $1 order by id limit 50) c
cross join lateral (
  select coalesce(json_agg(o), '[]') orders
  from (select * from "Order" where "customerId" = c.id order by id desc limit 3) o
) latest
order by c.id
```

<!-- /switch -->

```prisma
model Order {
  // ...
  @@index([customerId, id])
}
```

<!-- actions -->

- [Learn how `include` works ↗](https://www.prisma.io/docs/orm/fundamentals/relations-and-joins#one-to-many)
- [Declare an index ↗](https://www.prisma.io/docs/orm/contract-authoring/psl-syntax#indexes)

<!-- /actions -->

<!-- part: prisma-7 -->

## On Prisma 7, the preview feature `relationJoins` makes this list fast, once you have the index

With 50 orders each, it then takes 4.8 ms instead of 15. Without an index on the relation, it is the other way round: 584 ms, and 36 by default. The same holds with 1,000 orders each and the index on the customer only: 194 ms, and 112 by default.

<!-- actions -->

- [Turn on `relationJoins` ↗](https://www.prisma.io/docs/orm/v7/prisma-client/queries/relation-queries#relation-load-strategies-preview)
- [What else changes with Prisma 8](upgrading-from-prisma-7.md)

<!-- /actions -->

<!-- part: your-app -->

## The number of queries carries over to your app, the milliseconds don't

Of the 5.8 ms on Prisma 8, 2.5 are the network round trip to the database. [Estimate it for your own app](your-own-app.md)

---

**Read next:** [Counts and sums of related records](what-customers-spent.md)

<!-- actions -->

- [Start a new project ↗](https://www.prisma.io/docs/getting-started)

<!-- /actions -->

By the team that develops [Prisma ORM ↗](https://www.prisma.io/docs/orm). Prisma 8 is the current version. SQL without an ORM, sent through the `pg` driver, shows how fast the same work can be. [How we measure](how-we-measure.md)

<!-- Source: architecture.md, "The indexes": a try of the tests' author on a shared machine, 31 December 2026, third version (note: slices/latest-orders-index.md). The figures of the second version (354, 121, 317 and 313 ms) are withdrawn, because they came from a table unlike the shop's. The figures of the first trials for the index on the customer (13.9 and 91 ms with 1,000 orders) aren't used any more, because there each customer's orders lay together on the disk. The code is that of the shop (shop/prisma8/calls.ts, shop/prisma7/calls.ts, shop/pg/calls.ts). -->
