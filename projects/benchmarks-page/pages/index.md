---
address: /
section: none
search-title: "Prisma Performance: how apps perform with Prisma ORM"
for: Everybody who comes for the first time. Nora and Daniel first
question: What do I find here, and what does it mean for my app? Leads to 1, 2, 4, 6, 7 and 9
promise: What you see here holds for an app like yours, because it comes from a realistic app under realistic conditions
missing: Every figure from the shop. Bun, memory and pauses. SQL beside the concurrent lookups
---

# Prisma Performance

**Find out how an app like yours performs on Prisma ORM.**

We are building a realistic app, an online shop, and will measure it every night under realistic conditions, so that the results hold for yours. Until then, smaller trials show what makes a query fast or slow, what an upgrade from Prisma 7 changes, and whether Prisma is getting faster.

<!-- actions -->

- [Start a new project ↗](https://www.prisma.io/docs/getting-started)
- [On Prisma 7? See what changes](orm/upgrading-from-prisma-7.md)

<!-- /actions -->

<!-- switch: beside the opening. The title and the code stay, and only the bars change, because the code is the same. Two bars for each tool, for little and much data, on one scale in both views. Shows first: Index on customer and order id -->

**The same list as your data grows: 50 customers with their latest three orders**

```ts
await db.orm.public.Customer
  .where((c) => c.id.gt(after))
  .orderBy((c) => c.id.asc())
  .limit(50)
  .include('orders', (orders) =>
    orders.orderBy((o) => o.id.desc()).limit(3))
  .all();
```

**Index on customer and order id**

| Median response time | 5 orders each | 1,000 orders each |
| --- | ---: | ---: |
| Prisma 8 | 5 ms | 5 ms |
| Prisma 7 | 7 ms | 69 ms |
| Prisma 7 with its preview feature `relationJoins` | 4 ms | 4 ms |
| SQL without an ORM | 3 ms | 3 ms |

**Index on the customer only**

| Median response time | 5 orders each | 1,000 orders each |
| --- | ---: | ---: |
| Prisma 8 | 4 ms | 14 ms |
| Prisma 7 | 6 ms | 62 ms |
| Prisma 7 with its preview feature `relationJoins` | 4 ms | 91 ms |
| SQL without an ORM | 3 ms | 10 ms |

<!-- sign: calls -->
<details><summary>Trial, not the shop: single calls</summary>

One call after the other, median of 96, with a 2.5 ms network round trip to the database. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /switch -->

With few orders, all ways are close. 1,000 each are many for a shop, and then the version and the index decide. [Which index this list needs](orm/customers-with-latest-orders.md#slow)

## You will find many of your own queries in the example app

<!-- picture: four kinds of screens, each drawn by its shape. What one has in one's own app is large, the shop's example small below it. Each leads to its place on the page of the app. No figures -->

**In your app, and in the shop**

| In your app | In the shop |
| --- | --- |
| [A page of a list, with the total](example-app.md#category) | Browse a category |
| [One record and what belongs to it](example-app.md#product) | Open a product |
| [A list with the latest few of each](example-app.md#customers) | Look through customers |
| [Several changes that belong together](example-app.md#checkout) | Check out |

<!-- /picture -->

<!-- actions -->

- [Find your queries](example-app.md)

<!-- /actions -->

## A busy server answers about half as many requests on Prisma 8 as on Prisma 7

On average, Prisma 8 needs more CPU time for a request. The more your own code does, the less that matters. The server's pauses are longer, too: 100 to 140 ms, against 40 to 50.

<!-- chart: three groups of bars, longer is better. The first group is measured and drawn solid. The others are calculated, and drawn lighter. That the bars come closer together is the message -->

**Maximum throughput with plain ORM calls: requests per second on one CPU core**

| Your own code, for each request | Prisma 8 | Prisma 7 | SQL without an ORM |
| --- | ---: | ---: | ---: |
| almost none, measured | 960 | 1,870 | 3,910 |
| 1 ms, calculated | 489 | 651 | 797 |
| 5 ms, calculated | 165 | 181 | 190 |

We tried six processor models, always with one core: Prisma 8 answered 700 to 1,400, depending on the model. Node.js ran with a setting that helps Prisma 8.

Prisma 8 was announced as 42% faster. That was with prepared queries, and with other SQL. [Why the results differ](orm/why-benchmarks-disagree.md)

<!-- sign: load -->
<details><summary>Trial, not the shop: a small web server under load</summary>

Ten kinds of requests to a web server with one CPU core, with a 1 ms network round trip to the database. On some processors, it shared this core with other programs of the test, so all figures are probably too low. The figures are from an AMD EPYC 9V74, on which Prisma 8 reached 51% of Prisma 7. On the six processors that we tried, it was 40 to 55%. The setting of Node.js is `--no-memory-reducer`, and isn't the default. Calculated: a request took 1.04 ms of CPU time on Prisma 8, 0.54 on Prisma 7 and 0.26 with SQL. We added the time of your own code to that. Pauses: at 400 requests per second, in long runs on three processors. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

<!-- actions -->

- [Look up the queries of your app](orm/benchmarks.md)

<!-- /actions -->

## A single Prisma call can send 43 queries

This saves a customer with 20 orders of one item each. Prisma sends a query for each order and item, and the code doesn't show it. Starting and ending the transaction count, too.

<!-- chart: the code, and beside it three bars. Each bar has its number of queries as dots, like on the map of the example app -->

```ts
await db.orm.public.Customer.create({
  ...customer,
  orders: (o) => o.create(
    orders.map(({ items, ...order }) => ({
      ...order,
      items: (i) => i.create(items),
    })),
  ),
});
```

| | Response time | Queries |
| --- | ---: | ---: |
| Prisma 8 | 114 ms | 43 |
| Prisma 7 | 112–120 ms | 44 |
| SQL without an ORM | 13–14 ms | 5 |

<!-- sign: calls -->
<details><summary>Trial, not the shop: single calls on a busy computer</summary>

Rougher than the other trials, with a 2.5 ms network round trip to the database. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

<!-- actions -->

- [Find what your code doesn't show](orm/avoid-n-plus-1-queries.md)
- [All best practices](orm/best-practices.md)
- [My app is slow: find the cause](orm/find-the-cause.md)

<!-- /actions -->

## Upgrading from Prisma 7 means rewriting your queries, and three defaults change

Lists with the latest few of many related records can get much faster, unless you already use `relationJoins`. These defaults can slow your app down:

<!-- chart: three rows of text, Prisma 7 beside Prisma 8, without bars -->

**Prisma's defaults**

| | Prisma 7 | Prisma 8 |
| --- | --- | --- |
| Batches 50 lookups by id that run at the same time | yes: 2 queries, 6 ms | no: 51 queries, 21 ms |
| Transaction timeout | 5 seconds | none |
| Timeout for getting a connection for a transaction | 2 seconds | 20 seconds |

<!-- sign: calls -->
<details><summary>First row: trial with single calls. The others: documentation</summary>

The first row reads 50 orders, and then their customers. It is from a busy computer, with a 2.5 ms network round trip to the database. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

<!-- actions -->

- [See what changes for your app](orm/upgrading-from-prisma-7.md)

<!-- /actions -->

## Unreleased builds of Prisma 8 need less CPU time than version 8.0.1

In this test, version 8.0.1 needs about 1.5 times as much as Prisma 7. Under load, where large reads weigh more, it was about 1.8 to 2.5 times, calculated from the throughput. On one night so far, an unreleased build needed about as much as Prisma 7. Its throughput isn't measured yet.

<!-- chart: a line for the unreleased builds, a line for 8.0.1, a line for SQL, and Prisma 7 as a level line at 100%. Unreleased is drawn differently from released -->

**CPU time for each request, Prisma 7 = 100%**

| Night | Prisma 8.0.1 | Unreleased build | SQL without an ORM |
| --- | ---: | ---: | ---: |
| 27 December 2026 | 155% | 139% | 43% |
| 28 December | 149% | 137% | 47% |
| 29 December | 155% | 138% | 43% |
| 30 December | 156% | 114% | 42% |
| 31 December | 149% | 94% | 47% |

<!-- sign: nightly -->
<details><summary>Nightly test: ten requests of a small shop</summary>

Averaged so that each request counts alike. The processor changes from night to night. Node.js 24 with `--no-memory-reducer`, which helps Prisma 8 and isn't the default. Prisma 7.10.1, `pg` 8.23.1, PostgreSQL 18.

</details>

<!-- /chart -->

<!-- actions -->

- [Follow the progress](orm/progress.md)

<!-- /actions -->

## Repeat our CPU time test on your own machine

It takes about 20 minutes. You need Linux, two CPU cores, pnpm 10 or later, and Docker or Podman. The other trials can't be repeated yet.

```bash
git clone https://github.com/prisma/benchmarks
cd benchmarks
pnpm install
pnpm compare 8.0.1
```

<!-- actions -->

- [Run it yourself](orm/run-it-yourself.md)

<!-- /actions -->

---

**Not measured yet:** Bun, memory, and databases other than PostgreSQL. We don't compare Prisma with other ORMs.

By the team that develops [Prisma ORM ↗](https://www.prisma.io/docs/orm). Prisma 8 is the current version. SQL without an ORM, sent through the `pg` driver, shows how fast the same work can be.

[All results](orm/all-results.md) · This page as Markdown · All results as JSON

<!-- Sources. Panel: trials/prisma-8-first-results, "One call", both indexes. Create and lookups: the same, "Other calls". Throughput: trials/api-server, 736 to 1,378 over six processors, figures from run L2 (958, 1,869, 3,914). Worked out from the CPU time of a request, 1/958 s, 1/1,869 s and 1/3,914 s, because the core was 98 to 100% busy. 1.8 to 2.5 times the CPU time under load is calculated from 40 to 55% of the throughput. Pauses: first results. Time limits: the documentation of both versions. Nightly test: the samples on the branch nightly (results/*.json), first run of each night, worked out as scripts/report.ts does. The second run of 31 December gave the unreleased build 100%. -->
