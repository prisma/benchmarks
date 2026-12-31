---
address: /orm/upgrading-from-prisma-7
section: Upgrading
search-title: "Upgrading from Prisma 7: what changes in performance"
for: Daniel, who keeps an app running on Prisma 7 and has to say beforehand what an upgrade will change
question: 4 and 5
promise: You know what your app gains and loses, and what to do now, before you rewrite its queries
missing: All tasks of the shop on both versions, on Node and on Bun. Memory. The first response of a new server. Response time under load with the defaults of Node. The time of the sums, and SQL beside the lookups
---

# Upgrading from Prisma 7

**Know what your app gains and loses in speed, before you rewrite its queries for Prisma 8.**

You have to rewrite them all, because Prisma 8 has a new query API. Some queries get faster and some slower. **Check first that each relation has an index:** an upgrade adds none, and without one, a list with the latest few of each went from 36 to 693 ms. With one, it gets faster. With almost no code of its own, a busy server answers about half as many requests. The more your own code does, the smaller the difference.

<!-- actions -->

- [Should you move now?](#when)
- [What gets faster and slower](#queries)

<!-- /actions -->

<!-- part: busy -->

<!-- chart: three groups of bars, longer is better. The first group is measured and drawn solid. The others are calculated, and drawn lighter. That the bars come closer together is the message -->

**Maximum throughput with plain ORM calls: requests per second on one CPU core**

| Your own code, for each request | Prisma 8 | Prisma 7 | SQL without an ORM |
| --- | ---: | ---: | ---: |
| almost none, measured | 960 | 1,870 | 3,910 |
| 1 ms, calculated | 489 | 651 | 797 |
| 5 ms, calculated | 165 | 181 | 190 |

We tried six processor models: Prisma 8 answered 40 to 55% as many requests as Prisma 7, with a Node.js setting that helps Prisma 8. [Find the CPU time of your own code](your-own-app.md)

Prisma 8 was announced as 42% faster. That was with prepared queries, and with other SQL. [Why the results differ](why-benchmarks-disagree.md)

<!-- sign: load -->
<details><summary>Trial, not the shop: a small web server under load</summary>

Ten kinds of requests to a web server with one CPU core, with a 1 ms network round trip to the database. On some processors, it shared this core with other programs of the test, so all figures are probably too low. The figures are from an AMD EPYC 9V74, on which Prisma 8 reached 51% of Prisma 7. On the six processors that we tried, it was 40 to 55%. The setting of Node.js is `--no-memory-reducer`, and isn't the default. Calculated: a request took 1.04 ms of CPU time on Prisma 8, 0.54 on Prisma 7 and 0.26 with SQL. We added the time of your own code to that. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

<!-- part: queries -->

<!-- chart: one row for each call, with a bar for each tool on a plain scale. Each row has a scale of its own, because the rows come from different tests, and because the five rows on the same list are up to 120 times apart -->

**Response time of single calls**

| | Prisma 7 | Prisma 8 | SQL without an ORM | Prisma 8 takes |
| --- | ---: | ---: | ---: | --- |
| [Latest orders of 50 customers](customers-with-latest-orders.md), 50 each, **no index on the relation** | 36 ms | 693 ms | 68 ms | 19 times as long |
| The same, index on the customer | 16 ms | 9.6 ms | 7.4 ms | 0.6 times as long |
| 1,000 orders each, index on the customer | 112 ms | 51 ms | 55 ms | 0.5 times as long |
| 1,000 orders each, with [the order id in the index](customers-with-latest-orders.md#code) | 125 ms | 5.6 ms | 3.9 ms | a 22nd of the time |
| The same, with the preview feature `relationJoins` | 5.6 ms | 5.6 ms | 3.9 ms | as long |
| [Create a customer with 20 orders of one item each](import-a-customer.md) | 112–120 ms | 114 ms | 13–14 ms | about as long, with 43 queries where SQL needs 5 |
| [Read 50 orders, then look up their customers at the same time](customers-of-orders.md) | 6 ms | 21 ms | not measured | 3.5 times as long |

**Before you move, check that each relation has an index.** An upgrade adds none: it reads your old schema, and Prisma 7 never created them by itself. Without one, Prisma 8 searches the orders once for each customer, and Prisma 7 once for all of them. Only in a new app does Prisma 8 create the index of a relation. The column that you sort by makes it better still. [Which index a list needs](customers-with-latest-orders.md#code)

<!-- sign: calls -->
<details><summary>Trials, not the shop: single calls</summary>

A 2.5 ms network round trip to the database. All were measured on machines that others used at the same time, the last two on another one than the first five. In these, the orders of all customers lie mixed in the table, as they come in over time, and 50 orders each is an average. Without an index, only 12 calls, and the SQL is a statement that reads the orders of all customers at once. One that searches them for each customer took 684 ms. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

<!-- part: when -->

## When to move: now, later, or one route at a time

You have time: Prisma 7 gets bug fixes and security updates [until 22 June 2028 ↗](https://www.prisma.io/docs/orm/release-status). Several rows may fit your app.

| If … | then … | Next |
| --- | --- | --- |
| a relation has no index | add it before you move | [Declare an index ↗](https://www.prisma.io/docs/orm/contract-authoring/psl-syntax#indexes) |
| lists with the latest few related records are slow | turn on the preview feature `relationJoins` in Prisma 7, with the index that it needs | [What it changes](customers-with-latest-orders.md#prisma-7) |
| your server is often busy, and your own code takes little of its CPU time | stay on Prisma 7 for now, or measure your most frequent reads as [prepared queries ↗](https://www.prisma.io/docs/orm/reference/transactions-and-runtime#prepared-statements-postgresql) on Prisma 8, which are faster than ordinary calls and not in our trials | [Follow the progress](progress.md) |
| one request worries you | rewrite that one first and measure it. Both versions can run in one app | [Upgrade route by route ↗](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql-incremental) |
| your server has CPU time to spare, or your own code takes most of it | the response times above decide, and how many queries you have to rewrite | [Upgrade in one go ↗](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql) |

<!-- part: watch -->

## Prisma 8 has no batching of lookups by id, and no transaction timeout

| Prisma 7, by default | Prisma 8, by default | What to do |
| --- | --- | --- |
| Batches `findUnique` calls that run at the same time into one query | Sends a query for each | Use [`include`](avoid-n-plus-1-queries.md), or read a list of ids at once: `.where((c) => c.id.in(ids))` |
| Transaction timeout of 5 seconds | None | [Set a `timeout` ↗](https://www.prisma.io/docs/orm/fundamentals/transactions#options-and-isolation-level), and [keep transactions short](avoid-long-transactions.md) |
| Timeout of 2 seconds for getting a connection for a transaction | 20 seconds | [Set `poolOptions` ↗](https://www.prisma.io/docs/orm/reference/transactions-and-runtime#postgresoptions) |

<!-- part: server -->

## Under load, responses take longer on Prisma 8, and the server's pauses are longer

<!-- chart: three bars for each row, each row with its own scale -->

**Response time and pauses at 400 requests per second**

| | Prisma 7 | Prisma 8 | SQL without an ORM |
| --- | ---: | ---: | ---: |
| Median | 2.2 ms | 3.3 ms | 1.6 ms |
| 95th percentile | 6.7 ms | 8.3 ms | 4.8 ms |
| Pauses of over 30 ms | 8–11 a minute, of 40–50 ms | 7–8 a minute, of 100–140 ms | none |

<!-- sign: load -->
<details><summary>Trial, not the shop: a small web server under load</summary>

The trial at the top of the page. The pauses are from long runs on three processors. The probable cause is garbage collection.

</details>

<!-- /chart -->

<!-- chart: pairs of bars, each row with its own scale -->

**A quiet server, and a new one**

| | Prisma 7 | Prisma 8 | SQL without an ORM |
| --- | ---: | ---: | ---: |
| Median response time, 10 requests per second | 2.7 ms | 3.0 ms | not measured |
| Extra CPU time on a quiet server, where Node.js throws away compiled code to save memory | 8% | 22 and 32% | not measured |
| Warm-up time of a checkout | up to 1 min | up to 3 min | 6 s |

<!-- sign: load -->
<details><summary>Trials, not the shop: one or two runs each</summary>

The first row is one run with the default settings of Node.js. The second is for 5 requests per second, compared with `--no-memory-reducer`, which keeps the compiled code, in two rough runs for Prisma 8 and one for Prisma 7. We didn't record the processor. The warm-up time is how long new servers got traffic until a checkout needed its normal CPU time, on six machines, with `--no-memory-reducer`.

</details>

<!-- /chart -->

<!-- actions -->

- [See Prisma 7 and Prisma 8 under load](under-load.md)

<!-- /actions -->

<!-- part: new -->

## New in Prisma 8: sums of related records, and row locks

**Each customer, with the sum of their orders:** one query instead of two.

<!-- switch: the version, or both side by side where there is room -->

**Prisma 8**

```ts
await db.orm.public.Customer
  .orderBy((c) => c.id.asc())
  .limit(50)
  .include('orders', (orders) => orders.sum('totalCents'))
  .all();
```

**Prisma 7**

```ts
const customers = await prisma.customer.findMany({
  orderBy: { id: 'asc' },
  take: 50,
});
const sums = await prisma.order.groupBy({
  by: ['customerId'],
  where: { customerId: { in: customers.map((c) => c.id) } },
  _sum: { totalCents: true },
});
// then put the two lists together
```

<!-- /switch -->

**The next open order that nobody else is packing:** a call instead of [raw SQL](next-order-to-pack.md). We haven't measured the sums or the locks yet.

```ts
await db.transaction(async (tx) => {
  const order = await tx.orm.public.Order
    .where({ status: 'open' })
    .orderBy((o) => o.id.asc())
    .forUpdate({ skipLocked: true })
    .first();
  if (order === null) return;
  await tx.orm.public.Order.where({ id: order.id }).updateFirst({ status: 'packing' });
});
```

<!-- actions -->

- [Aggregates of related records ↗](https://www.prisma.io/docs/orm/reference/orm-client#refinements-aggregates-and-combine)
- [Row locks, and what they require ↗](https://www.prisma.io/docs/orm/reference/orm-client#row-locking)

<!-- /actions -->

---

**In the documentation:** [Coming from Prisma ORM 7 ↗](https://www.prisma.io/docs/orm/coming-from-prisma-orm-7) · [What isn't available yet ↗](https://www.prisma.io/docs/orm/coming-from-prisma-orm-7#not-available-yet)

**Read next:** [Progress](progress.md)

**Not measured yet:** Bun, memory, search, the first response of a new server, and most queries of [the shop](../example-app.md).

By the team that develops [Prisma ORM ↗](https://www.prisma.io/docs/orm). Prisma 8 is the current version. SQL without an ORM, sent through the `pg` driver, shows how fast the same work can be. [How we measure](how-we-measure.md)

<!-- Sources. Single calls: rows 1 to 5 from architecture.md, "The indexes", a try. The others: trials/prisma-8-first-results, "Other calls". Server: trials/api-server, run L2 (EPYC 9V74: 958, 1,869, 3,914). Worked out: a request takes 1/958 s = 1.04 ms of CPU time on Prisma 8 and 0.54 on Prisma 7, plus one's own, and the server is limited by its core, which was 98 to 100% busy. On the processor with the largest difference (Neoverse-V3), 5 ms gives the same twelfth, and 1 ms a quarter. 10 requests per second and pauses: first results. New server: trials/new-servers, six machines, also with the Node option. Time limits: the documentation of both versions. Unreleased build: 31 December, branch nightly. -->
