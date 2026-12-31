---
address: /orm/avoid-n-plus-1-queries
section: Best practices
search-title: "Avoiding N+1 queries with Prisma"
for: Nora while she builds, and anybody whose app is slow. Many arrive from a search
question: 2
promise: You find N+1 queries where the code doesn't show them, also those that Prisma itself sends
missing: Figures from the shop, on Node and on Bun. A loop that writes. SQL beside the concurrent lookups and the bulk upsert. The one call that replaces the lookups
---

# Avoid N+1 queries

**Find the N+1 queries that you can't see in your code.**

N+1 queries are one for a list, and one more for each of its records. In a plain loop, you see them. Mostly, they hide: in a function, in a resolver, or inside a single Prisma call.

<!-- actions -->

- [Check your own app](#check)
- [Load everything in one call](#code)

<!-- /actions -->

<!-- part: prisma -->

<!-- chart: for each call, a bar for the number of queries of each tool, with the time beside it. That one call sends so many is the news -->

**How many queries these calls send**

| | Prisma 8 | Prisma 7 | SQL without an ORM |
| --- | ---: | ---: | ---: |
| [Create a customer with 20 orders of one item each](import-a-customer.md), in one call | 43 queries, 114 ms | 44 queries, 112–120 ms | 5 queries, 13–14 ms |
| [Read 50 orders, then look up their customers at the same time](customers-of-orders.md) | 51 queries, 21 ms | 2 queries, 6 ms | not measured |
| [Create or update 100 records](price-list.md) in a transaction | 102 queries | 102 queries | not measured |

<!-- sign: calls -->
<details><summary>Trial, not the shop: single calls on a busy computer</summary>

Rougher than the other trials, with a 2.5 ms network round trip to the database. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

- **Create:** both versions of Prisma do this inefficiently, once there are two levels, here orders and their items. Orders alone take one query.
- **Lookups:** Prisma 8 doesn't batch them. Prisma 7 does.
- **Create or update:** neither version has a call for many records.

[What to write until this changes](workarounds.md)

<!-- part: check -->

## You have N+1 queries if one request repeats a statement in the log

Load one page of your app. On Prisma 7, the `PrismaClient` option `log: ['query']` shows its queries. On Prisma 8, add a query logger. A repeated statement comes from

- a function that a loop calls, also one that creates or updates
- a resolver or serializer that runs for each record
- `Promise.all`. Only Prisma 7 batches these queries, and only for [`findUnique`](customers-of-orders.md)
- one of the calls above

If the repeated queries take only a small part of the time, look for [another cause](find-the-cause.md), too.

<!-- actions -->

- [Copy a query logger for Prisma 8 ↗](https://www.prisma.io/docs/orm/middleware/authoring-custom-middleware)

<!-- /actions -->

<!-- part: code -->

## Load related records with `include`, where the list is read

<!-- switch: the version. Each view has the hidden queries and the one call side by side, each with its number of queries. Shows first: Prisma 8 -->

**Prisma 8**

51 queries, 21 ms

```ts
const orders = await db.orm.public.Order
  .orderBy((o) => o.id.desc())
  .limit(50)
  .all();
const list = await Promise.all(orders.map(withCustomer));

// in another file
async function withCustomer(order: { customerId: number }) {
  const customer = await db.orm.public.Customer
    .whereUnique({ id: order.customerId })
    .first();
  return { ...order, customer };
}
```

1 query

```ts
const list = await db.orm.public.Order
  .orderBy((o) => o.id.desc())
  .limit(50)
  .include('customer')
  .all();
```

**Prisma 7**

2 queries, 6 ms: Prisma 7 batches `findUnique`, but not `findFirst` or `findMany`

```ts
const orders = await prisma.order.findMany({
  orderBy: { id: 'desc' },
  take: 50,
});
const list = await Promise.all(orders.map(withCustomer));

// in another file
async function withCustomer(order: { customerId: number }) {
  const customer = await prisma.customer.findUnique({
    where: { id: order.customerId },
  });
  return { ...order, customer };
}
```

2 queries

```ts
const list = await prisma.order.findMany({
  orderBy: { id: 'desc' },
  take: 50,
  include: { customer: true },
});
```

<!-- /switch -->

This is *Page through all orders* in [our example shop](../example-app.md#all-orders). The one call isn't measured yet. For a relation to many records, give `include` a [limit](limit-results.md), and look at [what Prisma 7 reads in spite of it](customers-with-latest-orders.md).

Where `include` doesn't fit, as in a resolver, collect the ids: `.where((c) => c.id.in(ids))` reads each record once, in any order.

<!-- sign: calls -->
<details><summary>Trial, not the shop: single calls on a busy computer</summary>

Rougher than the other trials, with a 2.5 ms network round trip to the database. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- actions -->

- [Learn how `include` works ↗](https://www.prisma.io/docs/orm/fundamentals/relations-and-joins)

<!-- /actions -->

---

<!-- actions -->

- [Find slow queries with Query Insights, for Prisma Postgres ↗](https://www.prisma.io/docs/query-insights)

<!-- /actions -->

**Not measured yet:** Bun, and a busy server.

By the team that develops [Prisma ORM ↗](https://www.prisma.io/docs/orm). Prisma 8 is the current version. SQL without an ORM, sent through the `pg` driver, shows how fast the same work can be. [How we measure](how-we-measure.md)

<!-- Source: trials/prisma-8-first-results, "Other calls". 102 queries: 100 upserts, BEGIN and COMMIT, tried with 100 records of another table. The functions are ours: the trial had the same lookups in Promise.all. That Prisma 7 batches findUnique only: its documentation. -->
