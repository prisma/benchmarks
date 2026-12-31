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

Each customer needs a limit of their own. With an index on the customer, which Prisma 8 creates in a new app, every way that we tried got slow once customers had long histories, handwritten SQL, too. With the order id in the index, Prisma 8, `relationJoins` and SQL stay fast.

<!-- actions -->

- [Add the index](#code)
- [Read how `include` works ↗](https://www.prisma.io/docs/orm/fundamentals/relations-and-joins#one-to-many)

<!-- /actions -->

<!-- part: slow -->

<!-- switch: charts of response time, one at a time. Shows first the one that proves the opening, here the growing data. A second switch, Node.js or Bun, holds for all of them -->

**More data**

<!-- chart: two bars for each tool and length of the history, one for each index, side by side. The first two lengths share a scale, and the third has its own, with a break that one sees -->

**Median response time by the index: on the customer, and on customer and order id**

| | 10 orders each | 50 orders each | 1,000 orders each |
| --- | ---: | ---: | ---: |
| Prisma 8 | 6.1 ms | 8.5 → 5.7 ms | 354 → 6 ms |
| Prisma 7 | 7.2 ms | 14.8 → 12.9 ms | 121 → 107 ms |
| Prisma 7 with `relationJoins` | 4.6 ms | 14.5 → 4.0 ms | 317 → 5 ms |
| SQL without an ORM | 3.6 ms | 6.8 → 3.7 ms | 313 → 4 ms |

With 10 orders each, the better index hardly matters. Prisma 7 gains little from it, because by default it also fetches all orders into the app. **The whole cause isn't clear yet:** with the index on the customer, Prisma 7's query beats ours in SQL, so a better one may exist.

<!-- sign: calls -->
<details><summary>Try, not the shop: single calls on a shared machine</summary>

Median of calls one after the other, with a 2.5 ms network round trip to the database, on a machine that others used at the same time. The orders of all customers lie mixed in the table, as they come in over time. Prisma 8.0.1 and 7.10.1, PostgreSQL 18, December 2026. The shop will measure the same, and these figures can still change.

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

With 1,000 orders each and the index on the customer only, it was the other way round: `relationJoins` took 317 ms, and the default 121.

<!-- actions -->

- [Turn on `relationJoins` ↗](https://www.prisma.io/docs/orm/v7/prisma-client/queries/relation-queries#relation-load-strategies-preview)
- [What else changes with Prisma 8](upgrading-from-prisma-7.md)

<!-- /actions -->

<!-- part: your-app -->

## The number of queries carries over to your app, the milliseconds don't

Of the 5.7 ms on Prisma 8, 2.5 are the network round trip to the database. [Estimate it for your own app](your-own-app.md)

---

**Read next:** [Counts and sums of related records](what-customers-spent.md)

<!-- actions -->

- [Start a new project ↗](https://www.prisma.io/docs/getting-started)

<!-- /actions -->

By the team that develops [Prisma ORM ↗](https://www.prisma.io/docs/orm). Prisma 8 is the current version. SQL without an ORM, sent through the `pg` driver, shows how fast the same work can be. [How we measure](how-we-measure.md)

<!-- Source: architecture.md, "The indexes": a try of the tests' author on a shared machine, 31 December 2026. The figures of the first trials for the index on the customer (13.9 and 91 ms with 1,000 orders) aren't used any more, because there each customer's orders lay together on the disk. The code is that of the shop (shop/prisma8/calls.ts, shop/prisma7/calls.ts, shop/pg/calls.ts). -->
