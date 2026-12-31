---
address: /orm/why-benchmarks-disagree
section: How we measure
search-title: "Why benchmarks disagree about Prisma 7 and Prisma 8"
for: Daniel, who has to decide, and Priya, whom others ask whether the announced 42% is true. Most come from the front page or from Upgrading
question: 8
promise: You know which result is about your app, and can explain the difference to somebody else
missing: The research that the sign links to isn't on main yet, so its address doesn't answer until the branch is merged. Prepared queries in our own tests. Bun. An encrypted connection. Figures from the shop
---

# Why benchmarks disagree

**Find out which result is about your app: 42% more requests on Prisma 8, or about half as many.**

Both were measured on a server at its limit. With ordinary calls, Prisma 8 mostly answers fewer requests there than Prisma 7. With prepared queries, which you build once and run many times, it is ahead in about half of the results. On a server with little to do, the versions are closer.

<!-- actions -->

- [Which result is about your app?](#your-app)
- [How to explain the difference](#why)

<!-- /actions -->

<!-- chart: three lines, one below the other, on one scale with Prisma 7 as 100% in the middle. Left of it, Prisma 8 answers fewer requests, right of it more. Each result is a mark with the name of its test and of the request. The marks of Prisma's own tests look alike, and different from those of others. A range is drawn as a line between its ends. That preparing moves the marks to the right, and not all of them past the middle, is the message -->

**Requests per second on Prisma 8 at the server's limit, Prisma 7 = 100%**

| How the queries were written | Test | Requests | Prisma 8 |
| --- | --- | --- | ---: |
| Ordinary calls | Prisma: this site | ten kinds, a fifth of them with 500 rows, on six processors | 40–55% |
| | ikbenignace | nine queries each | 60% |
| | Sulat | one row | 44–70% |
| | Sulat | 50 rows | 49–74% |
| | Sulat | an order with its items | 60–81% |
| Prepared ORM calls | Sulat | 50 rows | 59–87% |
| | Sulat | one row | 75–97% |
| | ikbenignace | nine queries each | 109–111% |
| | Sulat | an order with its items | 131–177% |
| Prepared, with the SQL query builder | Sulat | 50 rows | 59–96% |
| | Sulat | one row | 78–128% |
| | ikbenignace | nine queries each | 136% |
| | Prisma: the announcement | mostly one record with relations | 142% |

<!-- sign: others -->
<details><summary>Four tests: two by Prisma, two by others</summary>

All are of November or December 2026, with Prisma 7.10. [Prisma's announcement](https://www.prisma.io/blog/prisma-orm-8), measured on a laptop with a release candidate. [Sulat](https://news.sulat.com/2026/12/24/prisma-orm-8/), a news site: Prisma 8.0.1, one CPU core, the range of five rounds. [ikbenignace](https://github.com/ikbenignace/node-vs-rust-api-bench): a company register, measured on a laptop with a release candidate. This site: Prisma 8.0.1, one CPU core, with a Node.js setting that helps Prisma 8. The range is that of the processors.

We show our own tests, and those that we found with Prisma 7 beside both ordinary calls and prepared queries. [All tests that we know](https://github.com/prisma/benchmarks/tree/main/trials/other-benchmarks).

</details>

With the SQL query builder, you write SQL in TypeScript.

Two more tests, with ordinary calls, show how far apart requests can be. [zaxovaiko](https://github.com/zaxovaiko/prisma-typeorm-drizzle-benchmark) found 41 to 64% for simple reads, lists and one record with its relations, but 270% for bulk inserts and 390% for three levels of related records. [rickylabs](https://github.com/prisma/orm/issues/31351) found about 30 to 42% for reads, with a release candidate and in a test that isn't published.

<!-- /chart -->

<!-- part: your-app -->

## First, look at how busy your server is

| If … | then … | Next |
| --- | --- | --- |
| your server has little to do | the versions are close: 3.0 ms on Prisma 8 against 2.7, in one run of our trial. Single queries decide | [What changes for single queries](upgrading-from-prisma-7.md#queries) |
| it is at a third to half of its limit | Prisma 8 already took 1.2 to 1.7 times as long in our trial, and paused for longer | [Both under load](upgrading-from-prisma-7.md#server) |
| its CPU is often fully busy, and you write ordinary calls | stay on Prisma 7 for now, or move one route and measure it. No test can tell you the size of the loss in your app | [Upgrade route by route ↗](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql-incremental) |
| most of that load is reads with related records | try them as prepared queries. In Sulat's test, an order with its items was ahead of Prisma 7 in all rounds | [Prepare a query ↗](https://www.prisma.io/docs/orm/reference/transactions-and-runtime#prepared-statements-postgresql) |
| you are on Prisma 8 already | prepare your busiest reads, simple ones, too. In Sulat's test, that saved 10 to 50% of the CPU time | [Prepare a query ↗](https://www.prisma.io/docs/orm/reference/transactions-and-runtime#prepared-statements-postgresql) |

The more your own code does for each request, the smaller each of these differences is.

<!-- part: why -->

## Prisma 7 reuses a query that it has built, and Prisma 8 builds an ordinary call each time

Prisma 7 does this by itself [since version 7.4 ↗](https://www.prisma.io/blog/prisma-orm-v7-4-query-caching-partial-indexes-and-major-performance-improvements). On Prisma 8, you prepare the query:

<!-- switch: the two ways of writing the same read, or both side by side where there is room -->

**Ordinary call**

```ts
const order = await db.orm.public.Order
  .where({ id })
  .include('customer')
  .include('items')
  .first();
```

**Prepared ORM call**

```ts
// once, when the app starts
const orderById = await db.prepare({ id: 'pg/int4@1' }, (params) =>
  db.orm.public.Order
    .where((o) => o.id.eq(params.id))
    .include('customer')
    .include('items')
    .prepared.first(),
);

// for each request
const order = await orderById.query(db.runtime(), { id });
```

<!-- /switch -->

This explains only a part of the difference: as prepared ORM calls, simple reads stay behind Prisma 7. Writes with the ORM can't be prepared.

<!-- part: announcement -->

## The announced 42% has more reasons than prepared queries

In that benchmark, the versions also differed in this:

- **Other SQL.** On Prisma 8, one query with a join loaded the related records. Prisma 7 sent a query for each table, as it does by default.
- **Other work in the app.** The database added up the totals of an order for Prisma 8. For Prisma 7, the app did.

It also differs from our trial, by its requests and by using all CPU cores and not one.

We found nobody who has measured how much comes from which. Prisma 7 wasn't tuned in any of the four tests. It can let PostgreSQL reuse its statements, by the option `statementNameGenerator`, which the documentation doesn't describe.

**In a sentence:** the 42% was with prepared queries and other SQL on Prisma 8, our result with ordinary calls on both, and both on a server at its limit.

**Not tested by us yet:** prepared queries and Bun.

---

**Read next:** [Upgrading from Prisma 7](upgrading-from-prisma-7.md)

<!-- actions -->

- [Run it yourself](run-it-yourself.md)

<!-- /actions -->

By the team that develops [Prisma ORM ↗](https://www.prisma.io/docs/orm). Prisma 8 is the current version. [How we measure](how-we-measure.md)

<!-- Sources. Announcement: the launch article and benchmarks.prisma.io (13,336 and 9,393 requests per second), code of prisma/prisma-orm-benchmarks, as read by the fact checker. Sulat: the table of the article, and the raw rounds in its zip. The ranges are the ratios within each of the five rounds (facts.md). CPU time saved by preparing: 201 to 145, 690 to 621 and 448 to 226 microseconds, for one row, 50 rows and the order. ikbenignace: 750 of 1,242 and 1,352 of 1,242 on 27 November, 1,380 and 1,685 of 1,239 on 1 December. This site: trials/api-server. Little load: 3.0 against 2.7 ms at 10 requests per second, one run with the default of Node.js. With the setting, medians were 0.91 to 1.03 times those of Prisma 7 at 100. A third to half of the limit: 400 requests per second, 30 to 55% of what Prisma 8 carried, medians 1.19 to 1.74 times. Reuse of built queries: the article on Prisma 7.4. The option: statementNameGenerator of @prisma/adapter-pg, since 7.6. zaxovaiko: 37 against 144 requests per second for three levels, 41 to 64% for one row, lists and one post with its relations, 1,183 against 3,247 for bulk inserts. rickylabs: 2.4 to 3.3 times fewer reads, a container test that isn't published. Rows and CPU time: README.md of the repository, 2.5 and 2.7 times for 500 rows, 1.25 to 1.5 for writes. -->
