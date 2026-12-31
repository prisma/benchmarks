---
address: /orm/customers-with-latest-orders
section: Benchmarks
search-title: "Latest related records of each row: query speed"
for: Nora, who chooses a database tool for a new app. Daniel comes here from Upgrading, Marta and Priya by a link
question: 1, for a query like hers. 4 and 10
promise: A list with the latest few records of each row stays fast, however many there are
missing: Figures from the shop, on Node and on Bun: with 95th percentile, at 10, 100, 200 and 400 requests per second and at the maximum. Where the time goes. Prepared queries. The results by release
---

# Latest related records of each row

<!-- in-the-shop: a line with a small picture of the screen. It leads to the place on the page of the app -->

**A list with the latest few of each.** [In our example shop: Look through customers](../example-app.md#customers)

**Load a list with the latest few records of each row, in one query that stays fast as they add up.**

Each customer needs a limit of their own, but a plain limit counts for the whole list. So by default, Prisma 7 reads all orders of these customers, and gets slower with every sale. With an index on customer and order id, Prisma 8 needs 5 ms, for 5 orders each or 1,000. Prisma 7 needs a preview feature, and is then slightly faster.

<!-- actions -->

- [Copy the code](#code)
- [Check your index](#slow)

<!-- /actions -->

<!-- switch: three charts of response time, one at a time. Shows first the one that proves the opening, here the growing data. A second switch, Node.js or Bun, holds for all of them -->

**More data**

<!-- chart: two bars for each tool, 5 and 1,000 orders. Prisma 7 jumps out, and the others stay level -->

**Median response time as customers order more**

| | 5 orders each | 1,000 orders each | Queries |
| --- | ---: | ---: | ---: |
| Prisma 8 | 5.0 ms | 4.8 ms | 1 |
| Prisma 7 | 6.6 ms | 69 ms | 2 |
| Prisma 7 with `relationJoins` | 4.0 ms | 4.1 ms | 1 |
| SQL without an ORM | 3.3 ms | 3.3 ms | 1 |

<!-- sign: calls -->
<details><summary>Trial, not the shop: single calls, 5 or 1,000 orders for each customer</summary>

One call after the other, median of 96, with a 2.5 ms network round trip to the database, and an index on customer and order id. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

**Busy server**

<!-- chart: response time over the load, a line for each tool, the 95th percentile as a lighter area above it, and the maximum as the end of the line. Empty for now -->

**Median and 95th percentile by requests per second, up to the maximum throughput**

Not measured yet for this query. For ten kinds of requests together, Prisma 8 answers [about half as many as Prisma 7](under-load.md).

<!-- /chart -->

**Bun**

Not measured yet.

<!-- /switch -->

<!-- part: code -->

## Put the limit inside `include`, and the sort column into the index

`include` loads related records in the same call. Without the limit, it loads all of them. `after` is the last id of the page before.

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

<!-- part: slow -->

## With 1,000 orders each, Prisma 8 takes three times as long without the sort column in the index

Prisma 8 creates an index on the customer by itself. With only that one, the database reads and sorts all orders of each customer.

<!-- chart: two bars for each tool, one for each index. With the smaller index, relationJoins jumps out -->

**Median response time, by the index**

| | Index on the customer | Index on customer and order id |
| --- | ---: | ---: |
| Prisma 8 | 14 ms | 5 ms |
| Prisma 7 | 62 ms | 69 ms |
| Prisma 7 with `relationJoins` | 91 ms | 4 ms |
| SQL without an ORM | 10 ms | 3 ms |

<!-- sign: calls -->
<details><summary>Trial, not the shop: single calls, 1,000 orders for each customer</summary>

One call after the other, median of 96, with a 2.5 ms network round trip to the database. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

<!-- part: prisma-7 -->

## On Prisma 7, the preview feature `relationJoins` makes this list fast, with the right index

Add the sort column to the index first. Otherwise, `relationJoins` makes the call slower once customers have many orders.

<!-- actions -->

- [Turn on `relationJoins` ↗](https://www.prisma.io/docs/orm/v7/prisma-client/queries/relation-queries#relation-load-strategies-preview)
- [What else changes with Prisma 8](upgrading-from-prisma-7.md)

<!-- /actions -->

<!-- part: your-app -->

## The number of queries carries over to your app, the milliseconds don't

About half of the 5 ms is the network round trip to the database. [Estimate it for your own app](your-own-app.md)

---

**Read next:** [Counts and sums of related records](what-customers-spent.md)

<!-- actions -->

- [Start a new project ↗](https://www.prisma.io/docs/getting-started)

<!-- /actions -->

By the team that develops [Prisma ORM ↗](https://www.prisma.io/docs/orm). Prisma 8 is the current version. SQL without an ORM, sent through the `pg` driver, shows how fast the same work can be. [How we measure](how-we-measure.md)

<!-- Source: trials/prisma-8-first-results, "One call". The code is that of the shop (shop/prisma8/calls.ts, shop/prisma7/calls.ts, shop/pg/calls.ts). The trial ran the same calls on a schema of its own. Worked out: one call 4.8 - 2.5 = 2.3 ms plus the round trip, loop 145 - 51 x 2.5 = 17.5 ms plus 51 round trips. -->
