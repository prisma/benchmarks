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

<!-- chart: beside the opening. Two groups of bars, median and 95th percentile, with the three tools in each, on one scale. The pauses are text below them -->

**A typical response of a small test server under load takes 3.3 ms on Prisma 8**

| | Prisma 8 | Prisma 7 | SQL without an ORM |
| --- | ---: | ---: | ---: |
| Median | 3.3 ms | 2.2 ms | 1.6 ms |
| 95th percentile | 8.3 ms | 6.7 ms | 4.8 ms |
| Typical pauses of the server | 100–140 ms, 7–8 a minute | 40–50 ms, 8–11 a minute | none |

At 400 requests per second on one CPU core, with plain ORM calls, and a Node.js setting that helps Prisma 8. Your own code comes on top. Up to about 0.1 seconds for the whole way to the screen, people feel that a system [reacts at once ↗](https://www.nngroup.com/articles/response-times-3-important-limits/). [Under load, in full](orm/under-load.md)

<!-- sign: load -->
<details><summary>Trial, not the shop: a small web server under load</summary>

A 1 ms network round trip to the database, on an AMD EPYC 9V74, one of six processors that we tried. On the others, the median on Prisma 8 was 1.2 to 1.7 times that on Prisma 7. The pauses are from long runs on three of them. Node.js ran with `--no-memory-reducer`, which helps Prisma 8 and isn't the default. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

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

## With almost no code of its own, a busy server answers about half as many requests on Prisma 8 as on Prisma 7

On average, Prisma 8 needs more CPU time for a request. The more your own code does, the less that matters.

<!-- chart: three groups of bars, longer is better. The first group is measured and drawn solid. The others are calculated, and drawn lighter. That the bars come closer together is the message -->

**Maximum throughput with plain ORM calls: requests per second on one CPU core**

| Your own code, for each request | Prisma 8 | Prisma 7 | SQL without an ORM |
| --- | ---: | ---: | ---: |
| almost none, measured | 960 | 1,870 | 3,910 |
| 1 ms, calculated | 489 | 651 | 797 |
| 5 ms, calculated | 165 | 181 | 190 |

On six processor models, Prisma 8 answered 40 to 55% as many requests as Prisma 7.

Prisma 8 was announced as 42% faster. That was with prepared queries, and with other SQL. [Why the results differ](orm/why-benchmarks-disagree.md)

<!-- sign: load -->
<details><summary>Trial, not the shop: a small web server under load</summary>

Ten kinds of requests to a web server with one CPU core, with a 1 ms network round trip to the database. On some processors, it shared this core with other programs of the test, so all figures are probably too low. The figures are from an AMD EPYC 9V74, on which Prisma 8 reached 51% of Prisma 7. The setting of Node.js is `--no-memory-reducer`, and isn't the default. Calculated: a request took 1.04 ms of CPU time on Prisma 8, 0.54 on Prisma 7 and 0.26 with SQL. We added the time of your own code to that. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

<!-- actions -->

- [Look up the queries of your app](orm/benchmarks.md)

<!-- /actions -->

## Without an index on the relation, a list with the latest few of each takes 693 ms on Prisma 8, and 36 on Prisma 7

In a new app, Prisma 8 creates this index, and the list takes 9.6 ms. An upgrade from Prisma 7 adds none, so check your schema before you move. Prisma 8 searches the orders once for each customer, and Prisma 7 once for all of them. With the order id in the index, too, the list takes 5.8 ms.

<!-- chart: three groups of bars, one for each column. The first group has a scale of its own, with a break that one sees, because its bars are up to about 100 times as long -->

**Median response time of 50 customers with their latest three orders, 50 orders each on average**

| | No index on the relation | Index on the customer | Index on customer and order id |
| --- | ---: | ---: | ---: |
| Prisma 8 | 693 ms | 9.6 ms | 5.8 ms |
| Prisma 7 | 36 ms | 16 ms | 15 ms |
| Prisma 7 with its preview feature `relationJoins` | 584 ms | 14 ms | 4.8 ms |
| SQL without an ORM | 68 ms | 7.4 ms | 3.5 ms |

<!-- sign: calls -->
<details><summary>Try, not the shop: single calls on a shared machine</summary>

Median of calls one after the other, with a 2.5 ms network round trip to the database, on a machine that others used at the same time. The orders of all customers lie mixed in the table, as they come in over time. Prisma 8.0.1 and 7.10.1, PostgreSQL 18, December 2026. 10,000 customers with 50 orders each on average, and 50 more with 1,000 each. Without an index, only 12 calls. For SQL without an index, we show one statement that reads the orders of all customers at once. One that searches them for each customer took 684 ms. The shop will measure the same, and these figures can still change.

</details>

<!-- /chart -->

<!-- actions -->

- [Which index your lists need](orm/customers-with-latest-orders.md#slow)

<!-- /actions -->

## A single Prisma call can send 43 queries

This saves a customer with 20 orders of one item each. Prisma sends a query for each order and item, and the code doesn't show it.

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

The start and the end of the transaction count as queries. Rougher than the other trials, with a 2.5 ms network round trip to the database. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

<!-- actions -->

- [What to write instead](orm/workarounds.md)
- [My app is slow: find the cause](orm/find-the-cause.md)

<!-- /actions -->

## Upgrading from Prisma 7 means rewriting your queries, and three defaults change

An upgrade adds no indexes, and a list whose relation has none can get 19 times slower. Prisma 8 doesn't batch lookups by id that run at the same time, has no transaction timeout, and waits 20 seconds for a connection instead of 2.

<!-- actions -->

- [See what changes for your app](orm/upgrading-from-prisma-7.md)

<!-- /actions -->

## Unreleased builds of Prisma 8 need less CPU time than version 8.0.1

In this test, version 8.0.1 needs about 1.5 times as much as Prisma 7. On one night so far, an unreleased build needed about as much as Prisma 7. Its throughput isn't measured yet.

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

Averaged so that each request counts alike. Under load, where large reads weigh more, it was about 1.8 to 2.5 times, calculated from the throughput. The processor changes from night to night. Node.js 24 with `--no-memory-reducer`, which helps Prisma 8 and isn't the default. Prisma 7.10.1, `pg` 8.23.1, PostgreSQL 18.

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

**Not measured yet:** Bun, memory, search, and databases other than PostgreSQL. We don't compare Prisma with other ORMs.

By the team that develops [Prisma ORM ↗](https://www.prisma.io/docs/orm). Prisma 8 is the current version. SQL without an ORM, sent through the `pg` driver, shows how fast the same work can be.

[All results](orm/all-results.md) · This page as Markdown · All results as JSON

<!-- Sources. Panel and throughput: trials/api-server, run L2 (medians 2.24, 3.30 and 1.56 ms, 95th percentiles 6.74, 8.30 and 4.79; 958, 1,869 and 3,914 requests per second). Calculated from the CPU time of a request, 1/958 s, 1/1,869 s and 1/3,914 s, because the core was 98 to 100% busy. Pauses: first results. The list: architecture.md, "The indexes", a try. The first trials had each customer's orders together on the disk, so their figures aren't used. Create: trials/prisma-8-first-results, "Other calls". Time limits: the documentation of both versions. Nightly test: the samples on the branch nightly (results/*.json), first run of each night, worked out as scripts/report.ts does. The second run of 31 December gave the unreleased build 100%. -->
