# Architecture: how we measure

*Details of [spec.md](spec.md) for those who build and maintain the tests. "The trial" is [our trial on GitHub's computers](../../trials/api-server/README.md), with a simpler shop. "Calculated" marks what nobody has measured. The first tests may correct every number here.*

## Words used here

- **Tool:** `pg`, Prisma 7 or Prisma 8. A **client** is one version of a tool in one way of writing, such as Prisma 8.0.1 with ordinary calls.
- **Noise:** how much a result varies by chance. The charts show it, because `pg`, Prisma 7 and the last release of Prisma 8 stay the same from night to night.
- **Kind of traffic:** the *mix* is the eight tasks of the shop's traffic with the shares in the spec. It is used for response time and for throughput. Each task also has its own results. A *request* is one call of a task over HTTP.
- **`dev`:** the newest build of the `main` branch of `prisma/orm`. It isn't released.

## Parts

| Part | Responsible for |
|---|---|
| Shop app, one per client | Answering the requests and cases over HTTP, with `node:http` on Node and `Bun.serve` on Bun, the web server that each runtime has |
| Calls, one file per client | The same queries as functions, one for each task, used by the app and by the test of the single calls. The code that results show is taken from here |
| Runner | Starting the database and one client after the other, checking answers, keeping the raw samples |
| Load generator | Sending requests on schedule, and timing each answer |
| Recorder | Checking that a test has a result, publishing. It runs on another machine than the tests, and runs none of the measured packages |

They live in `prisma/benchmarks`, beside the [present nightly check](../../README.md#every-night), and use what it has: installing builds, comparing answers, resetting rows, and opening issues.

## Why these tasks

**A task is there because a shop needs it.** The needs come from the code of Spree, Saleor, Bagisto and WooCommerce, from 8 Rails and 8 Django apps, and from what people work around in Prisma 7 ([research](../../trials/application-queries/README.md)).

- **The rating is stored with the product,** as most shops do that show one. It isn't an average worked out for each page.
- **Products are in several categories,** two on average. So the category page filters on a related record, as 16% of the lists do in the median of [the 19 apps](../../trials/app-query-patterns/README.md#1-which-queries-are-common).
- **Products have no variants,** which real shops have. Price and stock stand with the product, which keeps the checkout simple.
- **Checkout needs no row lock.** One statement reduces the stock, and a check in the database refuses to sell more than there is. `pg` locks the products in the order of their ids, but only so that two checkouts can't block each other for good. Row locks are measured in "Take the next order to pack".
- **If a price changes while a checkout runs, the tools differ:** `pg` locks the products before it reads their prices, and sells at the new one. Prisma's code reads the price without a lock, as its documentation leads to it, and sells at the price of a few milliseconds ago. The shop keeps both, because no customer is wronged by that.

**Search comes later, as a subject of its own,** because it brings full-text search with it.

**How near the database is to its limit:** by a try on PostgreSQL 18.7 alone, with two cores of a shared machine, the statements that `pg` sends for the eight tasks, in these shares, would run about 1,900 to 2,800 times a second. That is calculated from each task by itself and from a run of all eight with other shares. The category takes about half of that time. In the first whole night, `pg` reached more, about 3,450 requests per second, with 1.9 of the two cores busy. So the database was its limit, and it was also that of Prisma 7 with `relationJoins`. The main ways of Prisma stayed below it, with 1.1 to 1.6 cores busy. With the category page alone, the database limited most servers, but not Prisma 8.0.1 on Node, where the app did, nor Prisma 7 on Node, where the connections did. In a short run of the young shop, the whole traffic of `pg` was limited by the connections. Each result names its limit. If it isn't the app, the maximum of the tool is marked "at least", and the result says which way each percentage errs: `pg` looks slower than it is, and if it happens to Prisma 7, Prisma 8 looks better than it is. The CPU time for each request then compares them. Because of `pg`, runs by others are compared by the ratio of Prisma 8 to Prisma 7, and not to `pg`.

**Rejected as the app:** the ten requests of the present check alone, because each makes a single call; and one of the 19 open-source apps, because we would have to port it to every tool.

## Clients

Every test has four clients: `pg`, Prisma 7, the last release of Prisma 8, and `dev`. Each runs on Node and on Bun. A new release of a tool replaces the one before, the chart marks the day, and the medians begin anew. The app also has three faster ways, which stand beside the main results:

- **Prisma 8 with its reads prepared.** The whole traffic keeps a query plain if preparing makes its task slower alone, and the result names each one. So far, this is the next order to pack. Prepared, it is measured only as a task alone ([why](#a-prepared-query-that-is-slower)). Writes made with the ORM can't be prepared. `whereUnique()` and `cursor()` take no parameter of a prepared statement, so the prepared product page and the list of all orders use `where()`. The documentation doesn't name this limit, and the error messages of 8.0.1 point elsewhere.
- **`pg` with prepared statements,** by giving each query a name. In Prisma 8.0.1, a prepared statement also becomes a named statement in PostgreSQL. So `pg` needs the same, or it wouldn't show the upper bound. The same rule holds: the whole traffic keeps a query without a name if the name makes its task slower alone. So far, there is none.
- **Prisma 7 with `relationJoins`,** for the tasks that load related records: product page, category, customers with their latest orders, my orders, add to cart and checkout. Alone, it is measured only for these. In the whole traffic, it answers every task, as in an app that switches the feature on. The list of all orders isn't among the six, although it loads the customers: with `cursor`, Prisma 7.10.1 sends two statements with this feature, too, and gives no hint. The preview feature is set when the client is generated, so this is a server of its own. At its end, it also runs the cases of the latest 3 orders in one call, with each index and without one.

A better way of a single task needs no server of its own. Each server of Prisma with ordinary calls answers it as a request of its own, beside the usual one. The shop keeps the usual one in its traffic, because the documentation leads to it. So far there are three:

- the category page with [its total counted by the links](#the-total-of-the-category-page),
- the checkout with [fewer calls](#a-transaction-with-several-statements),
- the next order to pack [in one statement](#a-transaction-with-several-statements).

**Three more come with a later part of the work,** beside the plain call: add to cart without looking the product up, in both versions, and in Prisma 7 the customers' orders in raw SQL with the usual histories and the product page with three reads at once ([why these](#the-everyday-tasks-compared-with-pg)). They will make a night about 14 minutes longer (calculated).

**`pg` also has the checkout in the same steps as Prisma,** one statement after the other, as a request of its own on its server with ordinary calls. It shows which part of the difference comes from the steps, and which from Prisma.

Prisma 7's package for PostgreSQL also has an option for named statements (`statementNameGenerator`). Its documentation doesn't teach it, so we don't measure it.

- **`pg` is written as an experienced developer would write it by hand,** in one statement where good SQL allows it, because it shows how fast the work can be. If Prisma beats it for a week, our `pg` query is poor, and we correct it. `pg` stands for how fast the work can be without Prisma, and as the driver that Prisma uses by default, it shows what Prisma adds. Looking for a faster driver isn't part of this project.
- **Both versions of Prisma read a page and its total with `Promise.all`,** in the category and in my orders, which are 36% of the traffic. Prisma 7's documentation shows such a pair in [`$transaction([...])`](https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions) as an example of queries that run one after the other. But its table of techniques names this call for independent writes, and none for reading a page. Prisma 8 has no such call, and its documentation shows no list with its total. In Prisma 7, it would add `BEGIN` and `COMMIT`, and make the category wait for five round trips instead of two. A list gains nothing from it: at PostgreSQL's default isolation level, an order that arrives between the two queries is counted in either case.
- **All builds of Prisma 8 run the same code,** which may use only what the last release has. If a new release brings a better call, the app uses it from then on, and the chart marks the day.

## What we checked about Prisma 7 and 8

We made these calls once on 31 December 2026 on PostgreSQL 18, with Prisma 7.10.1 and 8.0.1, and read from the database what they sent. `BEGIN` and `COMMIT` count.

| Call | Prisma 7 | Prisma 8 |
|---|---|---|
| Create a customer with 20 orders of one item each | 44 statements | 43 |
| The same without items | 5, the orders in one statement | 4, the orders in one statement |
| 50 customers with the latest 3 of their 5 orders | 2 statements, all 250 orders read | 1 statement. The database returns only what was asked |
| The same with the sum, from an earlier trial | one more statement (`groupBy`), merged in code | the same 1 statement (`combine`) |
| 50 customers with the number and the sum of their orders, as in the shop | 2 statements, `findMany` and `groupBy`. The app merges them, and adds the zeros of customers without orders | 1 statement (`combine`). The sum of no orders is null |
| Latest order of 50 customers with 5 orders each | `distinct`: 1 statement, 250 rows read, 50 returned | `distinctOn`: 1 statement, 50 rows read |
| An order with its customer and items | 3 statements | 1 |
| 100 records by id at the same time | 1 statement (`findUnique`) | 100 |
| Upsert of 100 records in a transaction | 102 statements | 102 |
| Put one more of a product into a cart, as in the shop | 1 statement, `upsert` with `increment` | 1 statement if the product is new in the cart, and 2 if it is there already, because `upsert()` can't add to a value: `createAndCount` with `onConflict: 'skip'`, then `updateAndCount` |
| Create 100 rows with the bulk call | 1 statement | 1 |
| Take the next order to pack, as in the shop | 4 statements. It has no call for a row lock, so the app uses `$queryRaw` with `FOR UPDATE ... SKIP LOCKED` in a transaction. 20 requests at once got the 20 oldest orders, each once | 4 statements, the first query with `forUpdate({ skipLocked: true })` |
| The customer list, [with this code](../../trials/prisma-8-first-results/README.md#one-call-50-customers-with-their-latest-3-orders) | 2 statements, 300 rows read. With `relationJoins`, 1 statement, 50 rows | 1 statement, 50 rows read. Same data in all, also with SQL |
| The same list with the sum of all orders | 3 statements, 350 rows read | 1 statement, 50 rows read. Same data, also with SQL |
| Loop over 10,010 rows that stops after the first | no such call | all 10,010 read by default, 100 with the option `cursor` |

"Rows read" here means rows that the database sent to the tool. Related records that it packed as JSON into the row of their parent don't count as rows: in the customer list, the 50 rows also hold the orders. So these numbers don't show by themselves how much more one tool reads than another ([more](#queries-and-where-the-time-goes)). The tests also count the records that a tool loads, and record the bytes of the rows, and how many rows the database itself had to look at.

**From the documentation only, not tried:** `nativeDistinct` moves `distinct` into the database, and Prisma 7 has no sum or average inside `include`. In Prisma 8, `groupBy` of the ORM takes only fields, and the SQL query builder can group by a raw expression such as `date_trunc`. By the documentation, the day has the type `pg/timestamptz-date@1`. The query also needs an order by day, and `'UTC'` as the third argument of `date_trunc`, or the day depends on the session. That isn't tried. The ten everyday tasks exist in all three tools. The five tasks that are only cases don't yet.

**A list with a count isn't new in Prisma 8.** Prisma 7 can do that in one call with `_count`. A list with a sum or average is.

**Transactions,** tried once with Node 24 and each tool's defaults:

| | Prisma 7 | Prisma 8 |
|---|---|---|
| A transaction that waits between two queries | 4 s: succeeds. 7 s: the next query fails, because the limit is 5 s | 7 and 70 s: succeeds |
| All 10 connections are taken: a new transaction | fails after 2 s | fails after 20 s |
| All 10 connections are taken: a single query | was still waiting after 29 s, and succeeded when a connection was free | fails after 20 s |

## Who causes a slow pattern

The spec compares Prisma's SQL with SQL that a developer would write to return exactly what the app's calls ask for. Calls that the app makes at the same time count together, because Prisma could batch them. Calls of which each waits for the one before don't, because Prisma can't know what comes next. Raw SQL counts as a part of Prisma's call if it is only a function or an expression in it, and not if it is a query or carries another value for each record. We tested the rule on the patterns, on the category page, on a prepared statement, on the checkout, on the next order to pack, on the other everyday tasks, and on three others:

| Pattern | Would hand-written SQL do clearly less work for the same calls? | Has Prisma a better call, or is an index missing? | Cause |
|---|---|---|---|
| N+1 loop that reads | no, the calls come one after the other | yes, one call that includes the orders. With [long histories in Prisma 7](#the-loop-and-the-one-call-with-long-histories), only with `relationJoins` | the app. With long histories, Prisma 7's one call is no cure, because it needs more CPU time than the loop. That is Prisma's fault (see "Latest 3 orders of many customers") |
| N+1 loop that writes | no, the same | yes, a bulk create | the app |
| List, or all related records, without a limit | no, all rows were asked for | yes, a limit | the app |
| Filter without an index | no | an index is missing | the database schema |
| Latest 3 orders with an index on the customer only | no: one statement for all 50 customers took as long in a try | an index with the order id is missing | the database schema |
| Latest 3 orders without an index on the customer | yes, about a twentieth of the time (see "The indexes") | an index is missing | the database schema, and Prisma 8, which searches the orders once for each customer |
| Later page by offset | no, an offset was asked for | yes, a cursor | the app |
| Later page by offset with related records, Prisma 8, and Prisma 7 with `relationJoins` | yes, for a single call: it takes the page first, and looks up the customers of its 20 orders, not of all 20,000 | yes, a cursor. In Prisma 7 also `relationLoadStrategy: 'query'` | Prisma is inefficient. Only the offset itself, a small part of the time on a far page, is the app's choice |
| Concurrent lookups by id | yes, one query for several calls at the same time | | Prisma 8 lacks batching |
| Bulk upsert | yes if the calls are made together, no if one after the other | no | Prisma lacks a feature in both cases |
| Latest 3 orders of many customers, Prisma 7 | yes, for a single call, with the index on customer and order id | | Prisma 7 is inefficient |
| Nested create | yes, 5 queries and not 43, for a single call | | Prisma is inefficient |
| Total of a list filtered by a many-to-many relation | yes, for a single call: counting the links reads 3 pages of the database and not over 80 | yes, a count of the links. If the relation is implicit in Prisma 7, only in raw SQL | Prisma is inefficient |
| Prepared statement with a constant for which there is a partial index, Prisma 8 | yes, for a single call: with the constant in the SQL, PostgreSQL can use the index | yes, the same call without preparing | Prisma 8 is inefficient |
| Checkout: an update for each product in a loop | no, the calls come one after the other | no. No call takes another amount for each product, so it takes a query in SQL | Prisma lacks a feature |
| Checkout: getting the whole product back from `update()`, Prisma 7 | no, the call asks for all columns if it has no `select` | yes, the same call with `select`, or `updateMany` | the app |
| Checkout: reading the cart with three statements, and the new order again, Prisma 7 | yes, for single calls | | Prisma 7 is inefficient |
| Checkout: a savepoint around the nested create, Prisma 8 | yes, for a single call: one statement can store the order and its items, and leaves nothing if it fails | yes, two creates | Prisma 8 is inefficient. The savepoint is there by design |
| Checkout: steps instead of one statement | no, the calls come one after the other | no call writes to several tables in one statement | Prisma lacks a feature |
| Next order to pack: a query that locks it, then an update | no, the same | no. One update needs the query that locks in SQL, in Prisma 8 as a part of the call | Prisma lacks a feature |
| Add to cart: looking the product up first | no, the calls come one after the other | yes, the write alone, because the foreign key refuses a product that doesn't exist | the app |
| Add to cart: a second write if the product is in the cart already, Prisma 8 | no, the same | no, `upsert()` can't add to a value | Prisma 8 lacks a feature |
| Related records read after the ones that they belong to, as on the product page and in my orders, Prisma 7 | yes, for a single call: one statement with a join | `relationJoins`. If the key is known beforehand, also several calls at once | Prisma 7 is inefficient |
| Customers with what they spent: the count and the sum each read the orders, Prisma 8 | yes, for a single call: one subquery can return both | no | Prisma 8 is inefficient, but that is only a small part of its time here |
| Adding up orders by day in the app | no, all orders were asked for | yes, SQL that groups. The ORM itself has no call for it | the app. Prisma 7 also lacks a feature |
| **Transaction that waits for another service** | no | no | **the rule gives a wrong answer:** "Prisma lacks a feature" |
| *Not in the spec:* only the latest order (`distinct`), Prisma 7 | yes, for a single call | | Prisma 7 is inefficient |
| *Not in the spec:* reading all columns when three are needed | no | yes, `select` | the app |
| *Not in the spec:* customers with the sum of their orders, Prisma 7 | no, neither of its two calls can be better | no, `include` has no sum | Prisma 7 lacks a feature. Prisma 8 has it |

**The rule covers only what queries cost.** A transaction that waits costs others the connection, and not work in the database. What stands between its queries is the app's code, so the cause is the app. Whether a tool protects the app from it is a fact beside that, and no part of the cause: Prisma 7 ends a transaction after 5 seconds, Prisma 8 doesn't (see "Transactions" above), and neither does `pg`.

**Nor does the rule cover the CPU time of the app.** If a call asks for thousands of records, the SQL is right, and the cause is the app. But each tool also has to turn them into objects, and [Prisma 8 needs much longer for that](#many-records-in-one-answer) than Prisma 7. So the result says this beside the cause. Otherwise, a reader would think that only the app is to blame.

**The better way for a later page, the cursor, is fine in all tools.** In Prisma 7, a cursor was once reported to read almost the whole table. In 7.10.1, it doesn't: for page 1,000, the database looks at 43 rows, and at 41 with Prisma 8 and `pg`, each with the login check.

In GraphQL, each resolver knows only its own record, so a call with a list of ids wouldn't even fit there.

## A later page by offset, with related records

[The spec](spec.md#a-later-page-by-its-number-in-prisma-8) says what to write instead. This is why it is slow. For a list of orders with their customers, Prisma 8.0.1 sends one statement:

```sql
-- shortened
select "Order".*, (select … from "Customer" where "Customer"."id" = "Order"."customerId") as "customer"
from "Order" order by "Order"."id" desc limit 20 offset 19980
```

PostgreSQL works out the subquery for each row, also for those that it then skips. So `EXPLAIN` shows 20,000 loops of the lookup for 20 customers. A developer would take the page first and then join its customers, as `pg` does in our shop. Prisma 7 asks for the page alone, and then for its customers in a second statement.

We tried all ways with Prisma 7.10.1 and 8.0.1, in a database with the shop's tables, 10,000 customers and 550,000 orders, filled more simply than the shop. All gave the same answers. The times are medians in ms of 60 calls in each of two tries, one at a time, without an added round trip and without the web server:

| Orders with their customers, 20 on a page | Page 2 | Page 100 | Page 1,000 |
|---|---:|---:|---:|
| `pg`, the page first and then the join | 0.6 | 0.6 | 1.8 |
| Prisma 7 | 1.0 | 1.0 | 2.3 |
| Prisma 7 with `relationJoins` | 0.9 | 4.3 to 4.6 | 22 |
| Prisma 8 | 0.9 | 4.7 | 39 |
| Prisma 8, ids first | 1.2 | 1.4 | 2.3 |
| Prisma 8, orders first and then the customers | 1.0 | 1.2 | 2.7 |
| Prisma 8 with a cursor | 0.8 | 0.8 | 0.8 |

- **`relationJoins` in Prisma 7 does the same,** because it joins the customers before the offset. So whoever switches it on for the latest orders of many customers can make far pages of other lists slower. A single call gets the usual way back with `relationLoadStrategy: 'query'`. In another try with the same data, page 1,000 then took 2.1 ms instead of 22, with two statements and the same answer.
- **It costs more with more related records.** Page 50 of one customer's orders, 10 on a page with their items and products, took 6.5 ms with Prisma 8, and 1.8 with the ids first. It took 2.1 with plain Prisma 7, and 10 with `relationJoins`.
- **In the shop itself, hardly anything follows from it.** "My orders" shows only the latest 10, without an offset. The category page has one, but the traffic asks only for pages 1 to 3, and for page 3 the ids first gained nothing. For page 20, they took 1.9 ms instead of 3.2.
- **Why the spec shows the ids first,** and not the orders first: the code stays the same whatever belongs to a row, also if that is a list or has related records of its own.

## The loop and the one call with long histories

[The spec](spec.md#customers-with-many-orders-in-prisma-7) says what follows from this for an app on Prisma 7. We tried the slow pattern and its usual cure with histories of different lengths: 50 customers with their latest 3 orders, in the grown shop, with the shop's own code, Node 24.24.0, Prisma 7.10.1 and 8.0.1, and `pg` 8.23.1. For each length, 50 customers got that many orders, spread evenly over all orders. All ways gave the same answers. Each figure is the response time and the CPU time of the app, in ms, as the median and the mean of 25 requests, one at a time, on a shared machine. Most are the mean of two turns. Raw SQL, `Promise.all`, and Prisma 8 with the better index had only one:

| Index on customer and order id, round trip of 1 ms | 50 orders each | 100 | 200 | 400 | 1,000 |
|---|---:|---:|---:|---:|---:|
| `pg`, one statement | 4, 1 | 4, 1 | 4, 1 | 4, 1 | 4, 1 |
| `pg`, loop | 64, 4 | 64, 4 | 64, 4 | 64, 4 | 64, 4 |
| Prisma 7, one call | 9, 4 | 13, 7 | 19, 12 | 41, 33 | 120, 93 |
| Prisma 7, loop | 68, 8 | 68, 8 | 69, 9 | 69, 8 | 69, 9 |
| Prisma 7, loop with `Promise.all` | 11, 4 | 11, 4 | 11, 4 | 11, 4 | 11, 4 |
| Prisma 7, the orders in raw SQL | 5, 1 | 5, 1 | 5, 1 | 5, 1 | 5, 1 |
| Prisma 7 with `relationJoins`, one call | 4, 1 | 4, 1 | 4, 1 | 4, 1 | 4, 1 |
| Prisma 8, one call | 5, 2 | 6, 3 | 5, 2 | 5, 2 | 5, 2 |
| Prisma 8, loop | 72, 13 | 74, 13 | 75, 15 | 72, 15 | 72, 13 |

- **At a round trip of 5 ms,** the loop takes 274 to 289 ms with every tool. Prisma 7's one call takes 22 ms with 50 orders each, 33 with 200 and 129 to 140 with 1,000. So it stays ahead in the response time, and its CPU time is about the same as at 1 ms. The orders in raw SQL take 17 to 19 ms.
- **Where the two meet in Prisma 7:** at about 600 orders for each customer in the response time at 1 ms, and between 130 and 250 in the CPU time, depending on the run. The loop needed 8 to 9 ms of it in this try, 12 in a short run, and 16 in the trial below. All are read off between the measured lengths.
- **`relationJoins` changes nothing in the loop,** because its calls load no related records.
- **A short run of the shop agrees,** with five answers each and 1,000 orders for each customer: in Prisma 7, the one call took 113 ms, the loop 70, and the orders in raw SQL 7.

**With only the index on the customer, every way is slower with long histories,** except for Prisma 7's one call. These figures are from a trial in the shop of the nights, with 20 answers each, on a shared machine. With this index, the nights measure only the one call:

| 1,000 orders each, only the index on the customer, round trip of 1 ms | One call | Loop | Orders in raw SQL |
|---|---:|---:|---:|
| `pg` | 36, 2 | 121, 9 | |
| Prisma 7 | 112, 95 | 128, 16 | 39, 7 |
| Prisma 8 | 44, 8 | 133, 20 | |

- **The one call of `pg` and Prisma 8, and the raw SQL,** read all 50,000 orders in the database to find 150. A customer's orders arrive over time, so each lies on another page of the table. In a try on PostgreSQL alone, these 50,000 pages took 25 to 33 ms. `relationJoins` needed 122 to 135 ms in the database, in three short runs.
- **Our first figures with this index were too low, so they aren't shown here.** In that try, we had given the customers their orders by an update, and PostgreSQL writes changed rows next to each other. So it read about half as many pages, in 8 to 10 ms. With the better index, this hardly matters, because only 3 orders of each customer are read.
- **The loop is slower for customers who haven't ordered for a month.** For a single customer with many orders, PostgreSQL doesn't use the index. It goes through all orders from the latest on, until it has found three. The shop's customers with long histories have no orders in the last 30 days, so it passes over about 15,900 orders of others for each. All 50 queries took 55 ms in the database. With 1,000 orders each up to the last day, they took 5. So for such customers, the loop should stay about as fast as with the better index, but we haven't tried that with the web server.

## Many records in one answer

The same try also read all orders of 50 customers, without a limit, with the index on the customer and a round trip of 1 ms:

| All orders of 50 customers, response time and CPU time in ms | 50 orders each on average | 1,000 each |
|---|---:|---:|
| `pg`, packed as JSON by the database | 12, 5 | 158, 97 |
| Prisma 7 | 17, 12 | 255, 233 |
| Prisma 7 with `relationJoins` | 21, 8 | 326, 147 |
| Prisma 8 | 31, 23 | 475, 370 |

**Prisma 8 took almost twice as long as Prisma 7 in both, mostly because of its CPU time.** So an app that reads many records at once gets slower when it moves from Prisma 7. An earlier short run of the shop with five answers for each figure gave the same order for `pg`, Prisma 7 and Prisma 8, on Node and on Bun. A full run has to confirm how far apart they are.

**Adding up the sales in the app shows the same.** It reads 14,400 orders for 30 rows. In short runs on a shared machine, that took Prisma 8 99 to 113 ms of CPU time, Prisma 7 27 to 37, and `pg` 19 to 20. Adding up in the database took every tool at most 2. So the app is the cause, but it costs much more with Prisma 8.

## The total of the category page

[The spec](spec.md#3-pg-and-prisma-7-beside-every-result) says what is slow there, and what to write instead. This is what we tried, with Prisma 7.10.1 and 8.0.1, `pg` 8.23.1, Node 24.24.0 and PostgreSQL 18.7, on a shared machine. One request ran at a time. The times are planning and execution in PostgreSQL, in ms, as the medians of two tries with 700 requests each. *Pages read* are blocks of 8 kB, all from memory:

| Grown shop | Page 1 | Page 3 | Pages read, for page 1 and 3 |
|---|---:|---:|---:|
| `pg` | 0.36, 0.40 | 0.36, 0.42 | 173, 173 |
| Prisma 7, as in the shop | 0.99, 1.06 | 1.02, 1.23 | 183, 305 |
| Prisma 7, counting the links | 0.31, 0.33 | 0.38, 0.41 | 91, 213 |
| Prisma 8, as in the shop | 1.22, 1.26 | 1.42, 1.51 | 381, 895 |
| Prisma 8, counting the links | 0.45, 0.57 | 0.74, 0.75 | 288, 802 |

- **The count takes 0.7 to 0.9 ms of the shop's way.** PostgreSQL reads the index of all 7,000 products and compares it with the 500 links of the category. By the links alone, it takes under 0.1 ms.
- **The count takes longer the more products the shop has,** and not the category: 0.2 to 0.3 ms in the young shop with 1,000. For far more products than 7,000, PostgreSQL may choose another plan, which we haven't tried.
- **Prisma 8's list is slower on later pages,** because PostgreSQL also reads the pictures of the products that the offset skips ([why](#a-later-page-by-offset-with-related-records)): those of 60 products for page 3. Reading the links first and then their products avoids that (0.37 ms for page 3, in one try), but the second call has to wait for the first.
- **The response hardly gets faster at a round trip of 1 ms,** because the app asks for the list and the total at the same time. [The counted queries](#queries-and-where-the-time-goes) show this on Node and on Bun: Prisma 7 sends three, of which two stand in the longest chain, with both ways of counting. The two are the list and its pictures, so the total is hidden as long as it takes less time in the database than these two together and one round trip. Prisma 8 sends two that don't wait for each other. `relationJoins` does so, too.
- **Without an added round trip, the count can show in the whole call:** with Prisma 7, it took less time in both tries (1.02 instead of 1.25 ms, and 0.83 instead of 1.18). With Prisma 8, it took less in one and more in the other (1.22 instead of 1.62, and 1.74 instead of 1.61), so that proves nothing.
- **How sure this is:** what waits for what was counted. That this is why the response hardly gets faster is a conclusion from it. If the total is hidden, the time in the database falls with the links counted, and the response time hardly does. The first whole night agrees: on Node, the time in the database fell from 1.02 to 0.49 ms with Prisma 7, and from 1.43 to 0.84 with Prisma 8.0.1, and the median response time only from 4.06 to 3.94 and from 3.71 to 3.64. On Bun, it was similar.
- **What can gain is the maximum throughput,** if [the database or the connections](#the-apps-test) limit it. The count takes one of the 10 connections for a round trip and its time in the database, so a shorter one frees it sooner. The gain ends where the app's core is full. A core that is nearly full, below the 95% from which we name the app, already leaves little to gain. In the first whole night, the page alone reached 1,930 instead of 1,624 requests per second with Prisma 7 on Node and 2,379 instead of 1,784 on Bun, and 1,279 instead of 1,216 and 1,661 instead of 1,499 with Prisma 8.0.1, whose app was full with the links counted. It is one night, so the sizes of these gains can still change.
- **The database is spared most of its rows:** for page 3, it looks at 670 instead of 7,670 with Prisma 7, and at 1,359 instead of 8,380 with Prisma 8. This follows from the count of the queries, and not from a time.
- **In a short run of the shop, the same page took three times as long in the database** (3.3 to 3.8 ms, see [the two sizes](#the-two-sizes-of-the-data)). That was at 10 requests per second and after other requests had changed products. Changed products can explain a part: after the stock of each of the 5,000 products that the traffic asks for had changed once, without a vacuum, page 1 took 1.9 to 2.2 ms with both versions of Prisma, and 0.3 to 0.4 with the links counted, because a checkout doesn't change the links. We don't know how many products had changed in the short run, nor what explains the difference there. In the first whole night, which had a vacuum before each step, the page took 1.0 to 1.5 ms in the database with the main ways of Prisma.
- **PostgreSQL can also choose another plan for the count.** After 10,000 checkouts and a vacuum, it looked up each of the 499 products of the category instead of reading the index of all products. That read 1,046 pages instead of 83, and took 0.5 ms instead of 1.0, in one try.
- **An index on category and product isn't the cure.** With it, the shop's way still took 0.9 to 1.0 ms.
- **With a condition on the price,** which three quarters of the products met, both ways read all products of the shop, and took about as long.
- **`_count` on the category** counts the links in Prisma 7, but its statements wait for each other. With an implicit relation, it goes through the products again.
- **For an implicit relation in Prisma 7, [raw SQL](spec.md#3-pg-and-prisma-7-beside-every-result) can count the links.** Prisma stores them in a table named `_CategoryToProduct`, whose columns `A` and `B` are the ids of the two models, in the order of the alphabet. The total was right in all 21 categories. In three rounds with 1,500 calls of each way, taken in turn, without an added round trip, the medians for the whole call were 0.29 to 0.32 ms. Counting the links through a model took 0.33 to 0.36, and the shop's way 1.01 to 1.05. For this, we made the table as Prisma 7 makes it, from the links of the shop. We haven't tried it with a client whose schema has the implicit relation.

## A transaction with several statements

[The spec](spec.md#3-pg-and-prisma-7-beside-every-result) says what is slow in the checkout and in the next order to pack, and what to write instead. This is what we tried, with Prisma 7.10.1 and 8.0.1, `pg` 8.23.1, Node 24.24.0 and PostgreSQL 18.7, in the grown shop on a shared machine. The times are medians in ms of 90 calls in three runs, one every 100 ms, without the web server and the login check. At a round trip of 1 ms, a small query took 1.2 ms. The medians of the three runs then differed by up to 0.8 ms for `pg` and Prisma 7, and by up to 2.5 for Prisma 8.

**Where the time of a checkout with 3 items goes,** at a round trip of 1 ms:

| | Whole | Waiting for answers | of it in the database | The app between statements |
|---|---:|---:|---:|---:|
| `pg` | 2.4 | 2.2 | 0.28 | 0.2 |
| `pg`, in the same steps as Prisma | 12.4 | 11.9 | 0.45 | 0.5 |
| Prisma 7 | 18.4 | 15.6 | 0.43 | 2.8 |
| Prisma 8 | 18.7 | 14.7 | 0.45 | 4.0 |

So about 80% of the difference from `pg` is waiting, about 20% is work in the app, and about 1% is the database. The statements are:

| Step | `pg` in steps | Prisma 7 | Prisma 8 |
|---|---:|---:|---:|
| `BEGIN` and `COMMIT` | 2 | 2 | 2 |
| Read the cart with its prices | 1 | 3: cart, items, products | 1 |
| Create the order with its items | 2 | 3: order, items, the order again | 4: a savepoint, order, items, its release |
| Reduce the stock | 3 | 3 | 3 |
| Empty the cart | 1 | 1 | 1 |
| **All** | **9** | **12** | **11** |

**The ways to write it,** with 1 and with 5 items:

| | Statements | Round trip of 1 ms | 5 ms |
|---|---:|---:|---:|
| `pg` | 1, 1 | 2.4, 2.5 | 6.5, 6.6 |
| `pg`, in the same steps as Prisma | 7, 11 | 9.9, 15.0 | 39, 60 |
| Prisma 7, as in the shop | 10, 14 | 15.3, 21.6 | 57, 80 |
| **Prisma 7, one update and two creates** | 9, 9 | 14.5, 15.0 | 52, 53 |
| The same with `relationJoins` | 7, 7 | 11.9, 12.4 | 41, 41 |
| Prisma 7, all in one raw statement | 1, 1 | 2.8, 2.8 | 6.8, 6.9 |
| Prisma 8, as in the shop | 9, 13 | 15.2, 21.7 | 52, 75 |
| Prisma 8, only two creates instead of the nested one | 7, 11 | 12.3, 18.9 | 41, 64 |
| Prisma 8, only one update instead of the loop | 9, 9 | 14.8, 15.5 | 52, 53 |
| **Prisma 8, one update and two creates** | 7, 7 | 12.4, 12.9 | 41, 42 |
| Prisma 8, all in one raw statement | 1, 1 | 3.0, 3.1 | 6.8, 6.9 |

The rows of Prisma 8 are from a second try, except the last one. With 3 items, the shop's way took 18.4 ms there, and 18.7 in the first. For 3 items, one update and two creates took 12.8 ms with 8.0.1, 12.2 with `dev` and 12.3 on Bun.

**We measure the two ways in bold type,** because they have the fewest statements that we found with the rules of the shop still in TypeScript and without a preview feature. The code has the same steps in both versions of Prisma, and the same raw update. Only two creates in Prisma 8 need no raw SQL, but the loop stays, which grows with the order.

```ts
// Prisma 7. Reading the cart, working out the order and emptying the cart are the same as in the shop.
await prisma.$transaction(async (tx) => {
  const { totalCents, items } = newOrderOf(await readCart(tx, customerId, cartId));
  const order = await tx.order.create({ data: { customerId, totalCents } });
  await tx.orderItem.createMany({ data: items.map((item) => ({ orderId: order.id, ...item })) });
  await tx.$executeRaw`…`; // the one update from the spec
  const { count } = await tx.cartItem.deleteMany({
    where: { cartId, OR: items.map(({ productId, quantity }) => ({ productId, quantity })) },
  });
  if (count < items.length) throw new CheckoutRefused();
  return order;
});

// Prisma 8
await db.transaction(async (tx) => {
  const { Order, OrderItem } = tx.orm.public;
  const { totalCents, items } = newOrderOf(await readCart(tx, customerId, cartId));
  const order = await Order.create({ customerId, totalCents });
  await OrderItem.createAndCount(items.map((item) => ({ orderId: order.id, ...item })));
  await tx.execute(tx.raw.sql`…`.affectedCount().build()); // the one update from the spec
  const count = await removeBought(tx, cartId, items); // `deleteAndCount()`, as in the shop
  if (count < items.length) throw new CheckoutRefused();
  return order;
});
```

- **Checked:** both gave the right order, items, total, stock and cart, one after the other and with 170 checkouts of 5 products each from the same 12, 10 at once. Nothing blocked for good, and no stock fell below zero. Of 8 checkouts of the same cart at once, one succeeded. An empty cart, another customer's cart and a product without stock were refused, and changed nothing.
- **If a price changes meanwhile,** both sell at the old one, as the shop's code does.
- **What Prisma 7's `update()` returns:** by default, [all columns of the record](https://www.prisma.io/docs/orm/v7/prisma-client/queries/select-fields). The shop's loop has `select: { id: true }`, because it uses none of them. The times of the shop's way in this section were measured without it, which changes little. We measured the checkout of 3 items with and without it in turn, in three rounds of 250 calls each. At a round trip of 1 ms, the medians were 0.08 to 0.16 ms lower with it, such as 16.26 instead of 16.38. Without an added round trip, they were 0.13 to 0.14 lower, such as 2.78 instead of 2.92. So it gained in every round, but less than the calls within a round differ. It sends as many statements, and so does `updateMany` for one id, which returns only a number, and was about as fast in an earlier try. In Prisma 8, the shop uses `updateAndCount()`, which also returns only the number.
- **One `updateMany` for each quantity,** the only way without raw SQL in Prisma 7, makes checkouts fail: 37 and 50 of 170 in two tries, by a deadlock or the limit of 5 seconds. It locks the products in another order than their ids.
- **How many a second,** with 10 checkouts at once, a round trip of 1 ms and no web server, as the median of 5 rounds in each try:

| | Mostly different products | The same 3 products |
|---|---:|---:|
| Prisma 7, as in the shop, in three tries | 549, 468, 550 | 126, 147, 163 |
| Prisma 7, one update and two creates | 555, 560, 630 | 134, 258, 264 |
| Prisma 8, as in the shop, in two tries | 442, 477 | 122, 102 |
| Prisma 8, one update and two creates | 618, 620 | 165, 166 |

- **When many buy the same products,** each checkout holds the locks until its `COMMIT`, so all ways are far slower. The rounds of one try differed there by more than a factor of 3, so these figures don't show how much fewer calls help.
- **Sending statements together** isn't possible with Prisma. `pg` has an option for it (`pipeline`), with which the steps of 3 items took 6.4 ms instead of 12.4, in 4 round trips.

**Take the next order to pack,** at round trips of 1 and 5 ms:

| | Statements | 1 ms | 5 ms |
|---|---:|---:|---:|
| `pg` | 1 | 2.0 | 6.1 |
| `pg`, in the same steps as Prisma | 4 | 5.6 | 22.0 |
| Prisma 7, as in the shop | 4 | 6.6 | 22.9 |
| **Prisma 7, one raw statement** | 1 | 2.3 | 6.3 |
| Prisma 8, as in the shop | 4 | 7.3 | 23.6 |
| **Prisma 8, one update with a raw condition** | 1 | 3.0 | 6.9 |

```ts
// Prisma 7
const [order] = await prisma.$queryRaw<Order[]>`
  update "Order" set status = 'packing'
  where id = (select id from "Order" where status = 'open' order by id limit 1 for update skip locked)
  returning *`;
// Prisma 8. This changes one order, although the call is named `updateAll`, because the condition names one id.
const [order] = await db.orm.public.Order
  .where((o, { fns }) => fns.raw`${o.id} = (select id from "Order" where status = 'open' order by id limit 1 for update skip locked)`.returns('pg/bool@1'))
  .updateAll({ status: 'packing' });
```

- **Checked:** 200 requests, 10 at once, got the 200 oldest orders, each once. If somebody else has locked the oldest, both take the next one without waiting.
- **In Prisma 8, the query that locks the order reads only its id,** because the update returns the whole order. The times of the shop's way in the table are from before, when it read all columns. In three rounds of 250 calls each, this gained 0.08 to 0.18 ms of about 5.5 at a round trip of 1 ms, and 0.04 to 0.06 of 1.0 to 1.3 without one.
- **Prisma 8's SQL query builder** with the same condition took 2.6 ms. We measure the ORM's call, because the rest of the shop uses the ORM.
- **Without raw SQL and without a lock,** an app can read the oldest open order and then change it only if it is still open. In Prisma 7, this took 4.0 ms in two statements. But with 10 packers at once, it took about three times as long as the shop's way in one try, because they all go for the same order.

## A prepared query that is slower

[The spec](spec.md#3-pg-and-prisma-7-beside-every-result) says whom this can meet and what to do. The query finds the oldest open order for "Take the next order to pack":

```ts
const next = await db.prepare({}, () =>
  Order.where({ status: 'open' }).orderBy((o) => o.id.asc()).forUpdate({ skipLocked: true }).prepared.first(),
);
```

We tried it with Prisma 8.0.1, Node 24.24.0 and PostgreSQL 18.7 in the grown shop, once on a shared machine, with 150 calls of the task one after the other on one connection:

| | Calls 2 to 5 | From call 6 on |
|---|---:|---:|
| Not prepared | 5 to 7 ms | 5 ms, falling to 2.5 |
| Prepared | 4 to 7 ms | 45 to 80 ms, and it stays so |
| Prepared, and PostgreSQL told to plan each run anew (`plan_cache_mode=force_custom_plan`) | 4 to 5 ms | 6 ms, falling to 2.2 |

- **Why:** the shop has an index of only the open orders. Prisma sends `'open'` as `$1`, although it can't change in this prepared statement. A plan for all values of `$1` can't use that index. So PostgreSQL reads the orders from the oldest on, and passes over 525,450 that aren't open. `EXPLAIN` shows 0.02 ms for the first five runs, and 43 to 61 ms afterwards.
- **An ordinary index on status and id also helps.** The plan for all values can use it, and finds the orders of one status already sorted. In another try with 25,000 open orders among 550,000, PostgreSQL then read 5 pages instead of 6,852 for this query, and the task took 2.0 to 2.5 ms prepared instead of 45 to 61. With plain calls, it took 2.3 to 2.9. The index has 17 MB, and the one of only the open orders 0.6. It also gets an entry for each new order and each change of a status. The shop keeps its partial index.
- **What the setting costs:** PostgreSQL then plans every query each time, and saving that is a part of what preparing is for. So we don't use it.
- **What it costs to prepare every read:** in one short run on Node, the whole traffic then reached 696 requests per second. With plain calls, it reached 605 in the same run, and 805 and 824 in the two before. So the throughput hardly rose, if at all, although the app needed only 0.74 ms of CPU time for each request instead of 1.14 to 1.46. The database was nearly full: by calculation, this task took about half of its time, with 2% of the requests. The steps lasted one second, so the figures are rough. In the first whole night, with this query kept plain, the whole traffic reached 1,686 instead of 1,179 on Node, and 2,098 instead of 1,503 on Bun. Alone, the prepared statement reached about 60, with the database as the limit.
- **Why the whole traffic keeps it plain:** preparing is chosen query by query, and whoever sees one get slower turns it back. With this query prepared, the result would hide what the others gain.
- **The rule for other queries:** a task counts as slower if its median response time is longer, alone at 10 requests per second in the grown shop, by more than [the limit for this figure](results.md#when-a-tool-counts-as-faster-or-slower). If a task has several reads, only the one that causes it stays plain, which its time in the database shows. This is decided with the full measurements, and not anew each night. If the list of plain queries of a tool changes, its line of the whole traffic with prepared statements begins anew. All this holds for `pg` with named statements, too.
- **`pg` can have a similar fault:** with a name, our statement for all orders was slower than without, because one condition served both the first page and the later ones (`$1::int is null or id < $1`). So it is two statements.

## The everyday tasks, compared with `pg`

**In Prisma 7, and in the transactions of both versions, most of the additional time is spent on statements that wait for each other. The customers with their latest orders are one exception: there, Prisma 7 loads far too many records. So is the order by its tracking number, where nothing waits. Outside transactions, most of what Prisma 8 adds is its own work.** All figures here are from the first whole night, if nothing else is said, with Prisma 7.10.1 and 8.0.1. They are what Prisma adds to `pg`. By [the limit in the spec](spec.md#3-pg-and-prisma-7-beside-every-result), the first six tasks were far from `pg`, but my orders only in Prisma 7, and what customers spent only in Prisma 8:

| Task | Prisma | Median response time, Node / Bun | At 5 ms, Node (calculated) | CPU time at the maximum, Node / Bun | Statements that wait for each other, `pg` → Prisma | Distance + database + app, Node |
|---|---|---:|---:|---:|---:|---:|
| Add to cart | 7 | 2.9 / 2.8 | 10.9 | 0.6 / 0.3 | 3 → 5 | 2.2 - 0.1 + 0.9 |
| | 8 | 3.1 / 2.4 | 7.5 | 0.8 / 0.7 | 3 → 4.1 | 1.3 + 0.0 + 3.0 |
| My orders | 7 | 3.0 / 2.6 | 11.0 | 0.7 / 0.4 | 2 → 4 | 2.2 + 0.0 + 1.2 |
| | 8 | 1.5 / 0.9 | 1.5 | 0.9 / 0.7 | 2 → 2 | 0.0 + 0.1 + 1.8 |
| Checkout | 7 | 14.2 / 13.7 | 58.2 | 1.7 / 1.1 | 2 → 13 | 12.0 + 0.1 + 2.5 |
| | 8 | 14.6 / 13.9 | 54.6 | 2.4 / 2.0 | 2 → 12 | 11.0 + 0.1 + 4.3 |
| Customers with their latest orders | 7 | 4.5 / 4.5 | 8.5 | 4.5 / 4.0 | 2 → 3 | 1.1 + 0.6 + 4.2 |
| | 8 | 2.4 / 2.2 | 2.4 | 2.0 / 1.5 | 2 → 2 | 0.0 + 0.2 + 2.6 |
| Next order to pack | 7 | 4.2 / 3.8 | 16.2 | 0.6 / 0.4 | 2 → 5 | 3.3 + 0.0 + 1.1 |
| | 8 | 5.0 / 4.5 | 17.0 | 0.9 / 0.7 | 2 → 5 | 3.4 + 0.0 + 3.1 |
| Customers with what they spent | 7 | 2.0 / 1.6 | 6.0 | 0.5 / 0.3 | 2 → 3 | 1.1 - 0.1 + 0.9 |
| | 8 | 1.6 / 1.3 | 1.6 | 1.2 / 1.0 | 2 → 2 | 0.0 + 0.1 + 2.2 |
| Product page | 7 | 1.6 / 1.4 | 5.6 | 0.3 / 0.2 | 1 → 2 | 1.1 + 0.0 + 0.6 |
| | 8 | 1.1 / 0.7 | 1.1 | 0.5 / 0.3 | 1 → 1 | 0.0 + 0.0 + 1.5 |
| Category page | 7 | 1.4 / 1.2 | 5.4 | 0.4 / 0.3 | 1 → 2 | 1.1 + 0.5 + 0.7 |
| | 8 | 1.0 / 0.8 | 1.0 | 0.7 / 0.5 | 1 → 1 | 0.0 + 0.9 + 1.5 |
| All orders | 7 | 1.7 / 1.4 | 5.7 | 0.4 / 0.2 | 2 → 3 | 1.1 + 0.0 + 0.8 |
| | 8 | 1.3 / 0.9 | 1.3 | 0.7 / 0.5 | 2 → 2 | 0.0 + 0.0 + 1.8 |
| Order by tracking number | 7 | 0.6 / 0.4 | 0.6 | 0.2 / 0.1 | 2 → 2 | 0.0 + 0.0 + 0.7 |
| | 8 | 0.8 / 0.6 | 0.8 | 0.4 / 0.3 | 2 → 2 | 0.0 + 0.0 + 0.9 |

The last column divides the additional mean time [as described below](#queries-and-where-the-time-goes), without the rest. The app's part is somewhat too large, because it also counts work that no answer waits for.

**Why these limits for "far":**

- **Milliseconds, and not a factor,** because a developer pays in milliseconds. By CPU time, every task needs about twice as much as `pg` or more, so a factor would select them all.
- **2 ms of response time** are about what two needless round trips cost within a data centre. Where to draw the line is a judgement, and nothing that one could measure.
- **1 ms of CPU time:** if an app needs 2 ms of its own for each request, as in the spec's invented example, 1 ms more lowers what one core can answer by about 30%.
- **Near the limit, one night decides nothing.** What customers spent lies on it in both versions: 1.97 ms in Prisma 7 on Node, and 1.24 ms of CPU time in Prisma 8 on Node, but 0.96 on Bun.
- **At a round trip of 5 ms,** every task of Prisma 7 but the order by its tracking number would be far. So whoever shows one of these times also shows how many statements wait for each other.

**The better ways that we tried,** with 240 answers each, one after the other with short pauses, on a shared machine. Each gave the same answers as `pg`. Medians in ms, with a round trip of 1 and 5 ms:

| Way | | `pg` | As in the shop | Better way | Requests per second at the maximum |
|---|---|---:|---:|---:|---:|
| Add to cart without the lookup, Prisma 7 | Node | 4.3, 16.5 | 7.1, 27.5 | 5.8, 22.1 | 1,254 → 1,628 |
| | Bun | 4.2, 16.4 | 6.9, 27.3 | 5.6, 22.0 | 1,596 → 1,983 |
| The same, Prisma 8 | Node | 4.3, 16.5 | 6.3, 23.0 | 5.1, 17.5 | 948 → 1,190 |
| | Bun | 4.2, 16.4 | 6.3, 22.8 | 4.9, 17.3 | 1,277 → 1,512 |
| The customers' orders in raw SQL, Prisma 7 | Node | 5.7, 13.9 | 10.2, 22.8 | 7.3, 19.8 | 190 → 719 |
| | Bun | 5.5, 13.8 | 10.3, 22.7 | 7.3, 19.5 | 210 → 790 |
| The product page with three reads at once, Prisma 7 | Node | 2.0, 6.0 | 3.3, 11.5 | 2.0, 6.1 | 2,089 → 2,130 |
| | Bun | 1.9, 5.9 | 3.3, 11.5 | 2.0, 6.1 | 2,470 → 2,514 |

- **Add to cart** also stored the same carts as `pg`, after 100 requests at once for the same product, too. The trial's code for Prisma 8 didn't have `conflictOn` yet. With it, PostgreSQL gets the same statements, except that the `INSERT` names the key. We haven't checked a checkout of the same cart at the same moment, but the writes are those that the shop's code sends, too. PostgreSQL writes each refused product to its log.
- **The customers with their latest orders in Prisma 7:** in a profile, about half of the CPU time was the driver and Prisma's adapter reading the 2,500 orders, and a fifth was collecting garbage.

**Tried, and not measured each night:**

- **What customers spent, in Prisma 7, with two queries at once:** the totals of the first 50 customers with orders always include those on the page, so nothing has to wait for the ids. It took 5.6 ms instead of 7.1. But as soon as the list gets a filter or another order, the totals are silently wrong, so we don't advise it.
- **The same in Prisma 8:** about 1 ms faster, with the same CPU time, which is what makes the task far. The one call is clearer.
- **My orders, in Prisma 7, with the items in raw SQL:** 4.9 ms instead of 6.1. `relationJoins` gains as much without SQL, and is measured already.
- **Add to cart in one SQL statement, in Prisma 8:** as fast as without the lookup.
- **A list and its total in one call, in Prisma 8 (`combine()`):** slower, by 0.2 to 0.3 ms in my orders and 0.7 to 0.8 on the category page.

**What Prisma 8's own work is,** by one profile of each task on Node, so the shares are rough:

- **In the small tasks, a large part is building the query anew for each request.** Preparing took away 40 to 65% of the additional CPU time of the product page, the category, my orders, all orders, the tracking number and add to cart, where only the reads are prepared.
- **For the customers with their latest orders, it is the rows.** Reading the dates of the 185 records took about a fifth of all CPU time, 0.6 of 3.1 ms. So preparing took away only 19 to 23% there. Leaving out dates that a page doesn't show should help, but we haven't tried it.
- **On Bun,** we have no profile.

## Conditions

The rule is to use what users have by default. These are all the choices that touch it. "Before the nightly run" means once, while we build the tests.

| Setting | We use | Users have | Effect, and how we know |
|---|---|---|---|
| V8's memory reducer (`--memory-reducer`), which throws away optimised code when a server is quiet | on | on | See "One server at a time" |
| Connection pool | 10 | 10, in all three tools | With 10 and 32 requests under way, `pg` carried 3 to 7% less than with 30 in four side trials, and Prisma 8 showed no clear difference. Shop requests send more queries, so the pool may hold `pg` back more. Each limit says whether the connections set it, and the maximum is then marked "at least" |
| Cores for Node | 1 of the virtual machine's 4 | often 1, such as Vercel's default | With two, in one run, Prisma 8 had 52 answers over 30 ms instead of 186. The results say that there is one core |
| Memory for the web server | 2 GB | 2 GB is Vercel's default for one core | Node adapts its garbage collection to it, so another size gives other pauses |
| PostgreSQL's files | in memory, but each write of the write-ahead log (WAL) takes 1 ms | on a disk, often over a network | A commit waits about as long as on a common network disk. Data files and reading are as fast as memory. At the maximum of a single task that writes, this makes Prisma look better beside `pg` than files in memory alone. [Why, by how much, and how certain the 1 ms is](#what-a-disk-and-encryption-change) |
| Encrypted connection | no | mostly yes with managed databases | Costs each tool CPU time, and time when connecting, so also at the start of a server. [Measured once](#what-a-disk-and-encryption-change) |
| PostgreSQL's settings | 1 GB of buffers. Automatic vacuum is off, and we run `vacuum` before each step instead | vary, with automatic vacuum on | Same for all tools. See "The app's test" for the reason |
| Telemetry of the tools | off | on | Our rule. As far as we know, only the command line tools send any. Before the nightly run, we check that the clients send nothing while they serve |
| Framework, rendering, validation | none | yes | A real app needs more CPU time per request, the same with each tool, and carries less traffic. The results say so |

What departs, and by how much, is part of each result.

### What a disk and encryption change

**The nightly run keeps PostgreSQL's files in memory, but each write of the write-ahead log takes 1 ms, about as long as on an ordinary network disk of a cloud. The connection isn't encrypted.** We chose this delay, and it narrows the lead of `pg` over Prisma at the maximum of a single task that writes ([by how much](#what-the-delay-changes)). Our first rule had asked for a real disk, or for encryption, if one of them changes the order of the tools, or a result by over 10%. We measured both once, on the machine of the nights, on 1 January 2027. Neither changed the order of the tools in any figure that is steady enough to tell, but each changed single results by over 10%. We dropped the rule after we had seen these figures.

**Without a delay, the files in memory favoured `pg` at the maximum of a single task that writes.** With the main ways on Node, `pg` answered up to 26% fewer of these requests per second on our disk, and Prisma up to 8% fewer. These are the requests per second, in memory and on the disk:

| At the maximum | `pg` | Prisma 7 | Prisma 8 |
|---|---:|---:|---:|
| Checkout alone | 2,885 → 2,145 (-26%) | 463 → 455 (-2%) | 339 → 332 (-1%) |
| Next order to pack alone | 3,952 → 3,178 (-20%) | 1,191 → 1,148 (-4%) | 853 → 807 (-6%) |
| Add to cart alone | 2,644 → 2,316 (-12%) | 1,282 → 1,182 (-8%) | 906 → 890 (-2%) |
| Whole traffic | 3,522 → 3,480 (-1%) | 1,368 → 1,354 (-1%) | 1,108 → 1,074 (-1%) |

Each condition was measured first in some rounds and last in others, and the percentages for the checkout and the whole traffic weigh both orders the same. So they can differ from what the two figures beside them give: for the whole traffic with Prisma 8, these give -3%. The other two tasks had two rounds in one order only, so their losses may be overstated a little. In the checkout, `pg` answered 6.2 times as many requests as Prisma 7 in memory and 4.7 times on the disk, and 8.5 and 6.5 times as many as Prisma 8.

- **Why `pg` lost more:** each of the three tasks waited for the disk once, when it committed. On Node, Prisma's server kept its core busy meanwhile with other requests. That of `pg` used only about half of its core, so its maximum probably depended on how long each request held one of the 10 connections.
- **With Bun or in another way, Prisma could lose as much,** if its core isn't full there either. We haven't measured that.
- **Why the whole traffic hardly changed:** only 10% of its requests write, and the database's cores limited `pg` there.
- **With little traffic,** at 10 requests per second and on Node, the disk added 0.3 to 0.6 ms to the median response time of each of the three tasks. So a delay that is the same for every tool should hardly change [which tasks are far from `pg`](spec.md#3-pg-and-prisma-7-beside-every-result).

**Why the nights have a delay, and not a disk:**

- **By default, PostgreSQL waits for the disk at each commit,** and our rule is to use what users have by default. How long a write takes differs: 0.3 to 2.6 ms in the two tests below.
- **A disk would be one particular disk.** Ours made a small write safe in about 0.15 ms, which is far less than a common network disk needs. We also expect that a shared machine's disk is faster on one night than on another.

**We had promised to measure a slow commit first, and to add the delay only if the result met a criterion. We dropped both, because no result would have changed the decision.** Without any delay, our set-up departs from PostgreSQL's default. And the fast disk had practically met one part of the criterion, a ratio of two tools that changes by over 30% at the maximum of a single task: in the checkout on Node, the ratio to `pg` had changed by 32% for Prisma 7 and 33% for Prisma 8.

**Why 1 ms:** a *write* is one `fdatasync`, with which PostgreSQL makes the write-ahead log safe. In tests of December 2026, one small write to Amazon's standard network disk (gp3, in one zone) took 0.96 ms in [Ireland](https://www.dataa.dev/2026/12/02/ebs-multi-az-volumes-write-latency-failover-tested/) and 0.91 ms in [Tokyo](https://dev.to/aws-builders/designing-multi-az-block-storage-on-aws-write-latency-iops-and-failover-for-ebs-multi-az-volumes-1do5). On the faster and dearer io2, it took 0.33 and 0.34 ms. A copy in a second zone added 0.5 to 1.7 ms. We took gp3 and one zone, because these are defaults: [of Supabase](https://supabase.com/docs/guides/platform/compute-and-disk) for the disk, and [of Google Cloud SQL](https://docs.cloud.google.com/sdk/gcloud/reference/sql/instances/create) for the zone.

**How certain that is:** both tests were of disks on virtual machines, by one author each. We found no published time of a commit on a managed database itself. For a database with a standby in a second zone, 1 ms is too short.

#### What the delay changes

**Every effect of the delay is calculated so far,** because all measured figures in these documents are from before it. Before the page is published, we measure the effect once, with and without the delay, on the same code, on Node and on Bun. That is to tell readers how much our choice changes, and decides nothing.

- **A commit can take longer than a write.** It waits for the rest of a write that is under way, and then for its own. So when many arrive at once, each can take about 2 ms.
- **With little traffic,** each of the three tasks takes about 1 ms longer with every tool. If a write takes 2.5 ms on your disk, add another 1.5 ms.
- **At the maximum of a single task that writes, `pg` loses most, and Prisma looks better beside it than before.** Each request holds one of the 10 connections for 1.1 to 2.2 ms longer. With `pg`, a checkout holds it for only about 3.5 ms without the delay, and the core of its server was at most 0.6 busy in the first whole night, on both runtimes. With Prisma 7, a checkout holds it for about 20 ms, and on Node the core is nearly full in any case. So in the checkout on Node, `pg` would lose about 25 to 40%, and answer about 4 to 5 times as many requests as Prisma 7, instead of 6. That is rough: the database's cores are nearly full there, too, and on the fast disk, `pg` lost more than such a calculation gives.
- **The maximum of the whole traffic** changes little, because one request in ten writes: on Node, `pg` would lose at most about 7%, and Prisma at most about 3%. Where the database or the app is the limit, it is less.
- **A loop pays for each commit:** creating 100 products one by one takes about a tenth of a second longer, and one bulk create about 1 ms.

**How it works:** a small library of our own (`scripts/shop/slow-log/slow-log.c`) is loaded into PostgreSQL for everything that is timed. With it, no `fdatasync` returns in less than 1 ms. What only reads doesn't wait. Before each run, we store the median time of 200 small commits. The run stops if it is below 1 ms, or above 2 ms three times in a row. `pg_test_fsync`, which comes with PostgreSQL, shows the delay, too.

**What it gets wrong, compared with a real disk:**

- **It is always equally long,** however much is written. A real disk varies, and gets slower under load: in [one test](https://clickhouse.com/blog/posette-talk-recap-postgres-isnt-slow-your-storage-is) with far more load than the disk could take, a write at a commit took 11 ms. So our p95 of a task that writes is too good.
- **Only the write-ahead log is slow.** Data files are as fast as memory.
- **Aurora, Neon and a standby over the network work differently.** As we understand their design, a commit there doesn't wait for the write of another one. So for them, and for a faster disk, the delay lowers a maximum too much, and most for `pg`.

#### Why the connection isn't encrypted

**Encryption costs little,** and hardly moved the tools against each other in the whole traffic. We used TLS 1.3, with the main ways on Node and on Bun.

- **The maximum of the whole traffic** fell by 4% with `pg`, 6% with Prisma 7 and 8% with Prisma 8 on Node, and by 3, 3 and 1% on Bun. So no tool gained or lost more than 4% against another. On Node, Prisma seems to lose slightly more than `pg`, but differences this small can be chance.
- **What changed by over 10%** is mostly the CPU time of `pg` on Node, because it is so short: 16% more for a request of the whole traffic at the maximum, which is 0.02 ms. In the two tasks that we measured alone, it was 0.03 and 0.07 ms, or 19 and 11%. With both versions of Prisma, a request of the whole traffic needed 0.06 to 0.07 ms more, or 8 to 10%. In the checkout alone, the CPU time of Prisma 8 fell by 11% against that of `pg`, but the three rounds lie between 2 and 15%.
- **Connecting takes longer:** the first answer of a new server came 6 to 8 ms later with `pg` and Prisma 8, and 10 to 19 ms later with Prisma 7. With `pg`, that is 23 ms instead of 16 on Node. Later answers show no clear difference.

**What we haven't measured either:** a real disk for the slow patterns and the single calls; data that doesn't fit into memory; and encryption with a longer round trip or with other ways.

## The two sizes of the data

| | Young shop | Grown shop |
|---|---:|---:|
| Customers | 5,000 | 10,000 |
| Orders for each customer, on average | 10 | 50 |
| Orders | 50,000 | 500,000 |
| Products, in 20 categories | 1,000 | 5,000 |
| Products in each category, on average | 100 | 500 |
| Reviews for each product, on average | 10 | 50 |

**The grown shop is used for all tests,** because a shop that gets hundreds of requests per second has been running for a while. The young one stands beside it in two places, to show what growth does: each task at 10 requests per second, and the missing index on the tracking number.

**Histories grow along with the number of customers.** More customers alone change little, as an index finds the right ones: with 50,000 customers instead of 5,000, and 10 orders for each, Prisma 7 took as long as before for the customers with their latest orders (7.7 and 7.5 ms in the try described under "The indexes"). With 50 orders for each instead of 10, it took 14. What slows a task down are the rows that it reads for each customer or product:

| Task | What it reads more of in the grown shop | Slower? |
|---|---|---|
| Customers with their latest orders | all orders of 50 customers, 2,500 instead of 500, in the database. Prisma 7 also fetches them | all tools, Prisma 7 most |
| Customers with what they spent | the same 2,500 orders, in the database | all |
| Category | the rows that are counted: with `pg`, the links of the category, 500 instead of 100. With both versions of Prisma, all products of the shop, 7,000 instead of 1,000 ([why](#the-total-of-the-category-page)) | `pg` hardly, Prisma clearly: its time in the database was 1.0 to 1.3 ms in the young shop and 3.3 to 3.8 in the grown one, and that of `pg` 0.6 and 0.6 to 0.8 |
| My orders | the customer's orders. More come back, too: 8.5 instead of 5.9 on average, with their items | a little |
| Product page | the product's reviews, 50 instead of 10 | a little |
| Add to cart, checkout, next order to pack, find an order, first page of all orders | nothing | no |

The first two rows were tried, and the third in a short run of each shop on a shared machine. The others are what we expect.

- **Histories are uneven:** of each ten customers in a row, one has no orders and one has 35% of them, up to 175. Every page of 50 customers has the same mixture, so each asks for the same work.
- **Only for the cases,** the grown shop also has 50 customers with 1,000 orders each, and one category with 2,000 products. So it holds 550,000 orders and 7,000 products. These orders are older than 30 days, so they don't change the sales by day. The traffic never asks for these.
- **The large category holds the oldest products,** because otherwise it would slow down the others. When it held the newest, Prisma 8 read 2,201 products for the first page of another category, and now 201, because its statement goes through the products from the newest on. The count of both versions of Prisma still goes through it, which adds 0.2 to 0.3 ms in the database for each category page.
- **Orders come every three minutes,** so the grown shop has those of three years, and the young one those of 104 days.
- **What it costs:** the grown shop took 55 s to fill, and has 503 MB.

## The indexes

**The shop has the indexes that a new app has whose developer follows Prisma 8's documentation:** one on each foreign key, which [Prisma 8 creates by itself](https://www.prisma.io/docs/orm/contract-authoring/psl-syntax), and one for each filter that would otherwise scan a whole table, such as the tracking number, the open orders and the date of an order. All tools use the same database.

**An app that moves from Prisma 7 may lack those on foreign keys.** Prisma 7 creates none by itself, and when Prisma 8.0.1 reads the old schema through `prisma7Schema`, it adds none either ([its code](https://github.com/prisma/orm/blob/v8.0.1/packages/2-sql-family/2-authoring/contract-prisma7/src/interpreter.ts)). A real upgrade to 8.0.1 has shown the same: the index was missing, and nothing pointed it out. That slows lists with the latest related records or with all of them, nested lists, counts, and ordering by a count. We measure the first of these: the customers with their latest orders, without the index on the customer.

**An index that also holds the column that sorts isn't among them.** The documentation shows how to write one, but doesn't say that a list of the latest records needs it. So it is measured as the improvement. We tried all three with the data of the shop, 200 calls for each figure, one after the other, with a network round trip of about 2.5 ms, on a shared machine (Prisma 7.10.1 and 8.0.1, `pg`, Node 24.24.0, PostgreSQL 18.7, median in ms, the mean of two turns):

| 50 customers with their latest 3 orders | No index | On the customer | On customer and order id |
|---|---:|---:|---:|
| **10 orders each on average, the young shop:** `pg` | 100 | 3.5 | 3.2 |
| Prisma 7 | 10 | 7.5 | 7.3 |
| Prisma 7 with `relationJoins` | 99 | 5.0 | 3.9 |
| Prisma 8 | 102 | 6.1 | 5.1 |
| **50 orders each on average, the grown shop:** `pg` | 540 | 5.7 | 3.3 |
| `pg`, reading the orders of all customers in a second statement | 28 | 9.3 | 9.3 |
| Prisma 7 | 31 | 14 | 13 |
| Prisma 7 with `relationJoins` | 526 | 12 | 4.0 |
| Prisma 8 | 517 | 9.6 | 5.9 |
| **1,000 orders each:** `pg` | not used | 36 | 3.5 |
| `pg`, reading the orders of all customers in a second statement | not used | 37 | 39 |
| Prisma 7 | not used | 91 | 93 |
| Prisma 7 with `relationJoins` | not used | 131 | 4.3 |
| Prisma 8 | not used | 50 | 5.7 |

- **Without an index, Prisma 8 took about 17 times as long as Prisma 7.** Its statement searches the orders once for each customer, and Prisma 7's once for all of them. `EXPLAIN` doesn't show a sequential scan for it: PostgreSQL reads the orders backwards by their primary key, 50 times, and drops 120,770 rows each time ("Rows Removed by Filter").
- **With the index on the customer, Prisma 8 is faster than Prisma 7,** and the better index makes it faster again.
- **The result depends on the plan that PostgreSQL chooses.** In a table in which customers had 1,000 orders on average and one in ten had none, it read the orders backwards although it had the index on the customer. Then, in another try, Prisma 8 took 256 to 306 ms, Prisma 7 89 to 100, and one statement that numbers the orders of all customers 35. The shop doesn't have such data.

## The app's test

One client after the other, on Node and on Bun, in a new random order each night. Each gets a new server and a fresh copy of both shops, runs through all steps, and is stopped.

| Step for each client | Time |
|---|---:|
| Warm-up with the mix, as many requests as possible | 240 s |
| As many requests as possible, with 32 always under way: the mix with 1 ms and with 5 ms distance, then each of the ten everyday tasks alone, with 1 ms | 140 s |
| The mix at 100, 200 and 400 requests per second, as far as this is within 80% of the client's maximum | 180 s |
| The mix at 80% of the client's maximum | 60 s |
| 10 requests per second, each of the ten everyday tasks alone for 30 s, in the grown and in the young shop, all 20 in random order | 600 s |
| The cases, see "Cases and new servers" | about 15 min |

**The ten everyday tasks** are the eight of the mix, and two of the staff that aren't in it: list all orders, and find an order by its tracking number.

**The better ways of a single task** run in the same steps as a task alone, on the servers of Prisma with ordinary calls: the category page with its links counted, the checkout with fewer calls, and the next order to pack in one statement. The checkout of `pg` in the same steps as Prisma runs on the server of `pg` with ordinary calls. A request asks the server for such a way by its name, as in `POST /checkout/31?way=fewer-calls`. With its warm-up, described next, each takes about 82 s more for its server: about 4 minutes for one of Prisma, and less than 1 1/2 for one of `pg`.

**Whatever the mix doesn't send gets a warm-up of its own:** the better ways of a single task, the two tasks of the staff that aren't in the mix, and the prepared statement for the next order to pack. Each is sent for 5 s in each shop, which doesn't count: in the grown one directly before its maximum, and in the young one before the steps with 10 requests per second. Otherwise, what starts cold would look slower than it is. In a test with the better way of the checkout, a step of 12 s came out 3 to 5% too low without this warm-up, and 1 to 2% with it. In a run with one build of Prisma 8, all of these take 6 minutes.

**Left out, as the spec says:** the three faster ways run only the steps with as many requests as possible and those at 10 requests per second. Prisma 7 with `relationJoins` also runs the cases of the latest 3 orders.

- **Why four minutes of warm-up:** in an earlier trial, Prisma 8 needed up to three minutes of load until its CPU time per request stopped falling. We record this course for each client. From it follows how long a new server takes to reach its normal speed.
- **Why the two shops alternate:** at 10 requests per second, Node throws away optimised code after a while. If the young shop always came last, that would look like an effect of the data. Before this step, the app opens a second client to the young shop, and gets the mix there for 10 s, which doesn't count.
- **The mix comes before the single requests,** so that the highest memory at the maximum is that of the mix, and not of one large request before it.
- **A load above 80% of a client's maximum** isn't measured for it, and the result says so. The client may still be able to answer that many: with a maximum of 450 requests per second, 400 is possible, but slow.
- **Why 80%:** it is each client's own maximum, so the traffic differs between tools. It shows where a server begins to slow down. At 100%, requests queue up without end.
- **At 80%, a disturbance of the machine can look like a fault of a client.** In seven full runs, one after the other within 13 hours, over 1% of the requests failed in 3 of 42 such steps, twice with `pg` and once with Prisma 7. In 11 of the other 39, answers were delayed for 2 to 30 seconds without a break. Every client was affected, on Node and on Bun, and the two quietest runs had no such step. This points to the machine as the cause, but doesn't prove it. An explanation that we haven't tested: only a fifth of the capacity is left to work off a queue, so a stop of one second takes about four more to clear. These runs had an earlier set-up, with Docker and only three tasks in the shop.
- **The machine need not be the only cause.** In the first whole night, two of the eight servers that had this step didn't hold the load, both with Prisma 8 on Node. In the one with the unreleased build, 37% of the requests failed. In the one with 8.0.1, 0.5% failed, and answers were delayed for 34 seconds without a break. The machine took hardly any processor time away from this second one, but each of its requests cost 1.05 ms of CPU time, and 0.85 at the maximum. So its core was nearly full at 80% of the maximum. We don't know whether that started the delay or came from it, and for the other server, that night stored too little to tell. One night doesn't show whether it happens again.
- **So the result of this step is how many of the last seven nights the server held the load,** with the median response time, and no p95. [The results](results.md#which-measurements-can-be-compared) say when a load was held. A fixed load can lie near a client's maximum, too: in two of the seven runs, answers of Prisma 8 on Node were delayed for over 2 seconds without a break at 400 requests per second. So at every load, a client is said to fail only if it failed on at least four of the seven nights. The step at 80% stays, because a lower share would only hide how little reserve a server has there.
- **CPU time for each request** comes from the steps in which it runs alone, at its maximum and at 10 requests per second. When the requests are mixed, only that of the whole process is known. It shows in which task a version gained.
- **Why one request at a time at 10 requests per second:** the server is almost always idle there, so the requests hardly influence each other, and in this way we can also measure the CPU time and the database time of each. Each gets about 300 answers a night, so its p95 rests on 15 and needs the median of seven nights that the charts show.
- **A p95 needs at least 200 answers a night.** In the mix, a task with a share of 2% gets about 120 in 60 s at 100 requests per second, and 240 at 200. So at 100, only its median is shown. Longer steps would lengthen the night for a figure that the next load gives anyway.
- **The figure for the whole traffic at 10 requests per second** isn't measured. It is worked out from the spreads of the eight tasks, each counted by its share in the mix.
- **Why a vacuum before each step:** each order that is packed and each product that is sold leaves an old version of its row behind, so a tool would be slowed by its own work in earlier steps, and a fast one most. After as many writes as `pg` makes in a full run, its next order to pack read 202 pages of the database instead of 29, and the category page of Prisma 7 5,235 instead of 247. A vacuum takes about 0.2 s, and brought the time in the database back to about what it was. The next order to pack then read 30 pages, but the category page of Prisma 7 still 1,209. Automatic vacuum would start at another moment for each tool. What a tool leaves behind within a step stays.
- **Why random arrival:** requests arrive at random times and don't wait for slow answers, as with real users. A load generator that waits would hide a stopped server. In the trial, it showed 5.5 ms where the truth was 64 ms.
- **Why 32 requests under way:** that is about three for each of the 10 connections, so the app always has work. The trial used 32, too.
- **What set the limit** is the app if its core was at least 95% busy; else the database if its two cores were at least 85% busy; else the 10 connections, if they were all in use. Otherwise, the result says that we don't know. The order matters: with 32 requests under way, some nearly always wait for a connection, also when the database is what is slow. If it wasn't the app, the maximum is marked "at least", with every tool. **"The connections" doesn't mean that only more of them help.** It says that all were in use while neither the app nor the database was full. Each query keeps its connection for the round trip and its time in the database, and a transaction keeps one until its end. So shorter or fewer queries raise the maximum, too, until the app or the database is full. In a task that writes, the connections may also be waiting for the write-ahead log. We checked this on our machine with 10 and with 30 connections. PostgreSQL was the limit for the checkout of `pg` at 87 and 90%, because more connections didn't help. With a round trip of 5 ms, the connections limited every tool: with 30, the maximum of the mix rose by 31 to 162%. With 1 ms, the app limited both versions of Prisma, except for Prisma 7 on Bun, where the checkout was limited by the connections and the mix lay on the border.
- **That check had only the first three tasks,** with other shares and data. The next two points are from the first whole night, with the whole traffic of the grown shop. It is one night, and a limit near its border can change.
- **With 5 ms, the connections limited all 14 servers.** The app used 0.2 to 0.7 of its core, and the database 0.4 to 0.9 of its two. Each query kept its connection for 5.5 to 6.5 ms: the round trip, and 0.5 to 1.5 ms for everything else, such as its time in the database, or the app's work between two statements of a transaction. So with every tool, the 10 connections carried about 1,540 to 1,820 queries per second, and the number of queries decides most. Weighted by the shares of the traffic, `pg` sends 1.26 for each request, Prisma 8 1.95, and Prisma 7 3.48, or 1.94 with `relationJoins`.
- **With 1 ms, each query keeps its connection for a much shorter time,** so the app or the database can be full first. The database limited `pg` and Prisma 7 with `relationJoins` (1.85 to 1.93 of its two cores). The app limited Prisma 8.0.1 with plain calls (0.99 and 1.00 of its core). The connections limited Prisma 7 with plain calls, where the app used 0.91 of its core on Node and 0.75 on Bun. They also limited Prisma 8.0.1 with prepared statements (0.94 and 0.87 of the app's core) and `pg` with named statements (1.68 and 1.67 of the database's cores). The unreleased build lay on the border between the app and the connections (0.95 and 0.93).
- **So the order of two tools can turn round with the distance.** Prisma 8.0.1 sends fewer queries than Prisma 7, and needs more CPU time for each request (0.85 instead of 0.65 ms on Node, and 0.66 instead of 0.46 on Bun). In that night, it answered fewer requests than Prisma 7 at 1 ms, and more at 5 ms.

**The load generator** is the trial's small Go program, cleaned up. `oha`, which we use today, can't report times by kind of request. k6 can, but we expect it to take too much of the shared processor cores. If that is wrong, we take k6, which people know.

## Another distance to the database, another machine

- **Distance:** with a round trip of 5 ms instead of 1 ms, add 4 ms for each sequential query, including the first. *Sequential* are the queries in the longest chain in which each waits for the one before.
- **Another processor** changes all times: in our trial, by a factor of up to 2.8. The comparison between the tools changed less: Prisma 8.0.1 had 40 to 55% of the maximum throughput of Prisma 7 on six processor models.

## One server at a time

Except in the test of memory, only one server exists at any moment, and it works from its start to its end. In the trial, servers took turns and waited for each other, because GitHub's computers changed their speed during a run. Waiting has a price: since version 24.23, Node throws away optimised code when a process is quiet, to save memory (its *memory reducer*), and a server that waits for its turn would pay for that. A server that never waits is quiet only when its traffic is little, as with a user. So Node's defaults stay as they are.

**What this gives up:** if a neighbour is busy for an hour, one client suffers and the others don't. Over several nights, that evens out, more or less (see "Where the tests run"). The random order is needed for it, because a neighbour that is busy at the same hour every night would otherwise always hit the same client. The charts show the median of the last seven nights for each client, and compare these medians, not single nights.

## Memory

Every night, for all four clients on both runtimes at the same time, because speed doesn't matter here. They share one database. Only the exports run one after the other.

| Result | How |
|---|---|
| With little traffic | memory of the process (resident set) after ten minutes at 10 requests per second |
| At the busiest moment | the highest value in the app's test while the mix runs at the maximum. Later steps don't count, because a process rarely gives memory back |
| Whether it keeps growing | an hour at 100 requests per second. We compare the memory of the process at the end of the second and of the last quarter of the hour. On Node, also what is still in use right after full garbage collections |
| Large results | the highest value while exporting 100,000 order items: all at once, in a loop, with `cursor`, and page by page. Each way gets a new server, because a process rarely gives memory back |

An hour doesn't prove what happens after days, and the results say so. The container has 2 GB. A client that needs more is reported as "ran out of memory", and not repeated with more.

## Single calls

One process per client and runtime makes the calls, through the same functions as the app where the app has them. It reaches PostgreSQL with the app's drivers, over TCP on the same machine, and nothing is added to the distance. It runs on a copy of the grown shop, after the steps of the same client's server, when that has stopped.

- **Twelve kinds of calls:** reading 1, 50 and 5,000 rows, and 50 customers with their latest 3 orders; create, update, upsert and delete of one row, and creating 100; and three that are new in Prisma 8, which are a sum inside `include`, `distinctOn`, and taking the next free row.
- **Two ways for each kind:** one call at a time, and ten always under way, as with ten connections. One at a time leads, because it is to show how much of a request's time a call takes. Ten at once stands beside it, as what changes on a busy server.
- **Course:** one warm-up of two minutes with all kinds in turn, ten under way, then each kind alone, for five seconds in each of the two ways, all in random order. We measure how long each call takes, and the processor time of the whole process, garbage collection included, divided by the number of calls.
- **Time:** about 35 minutes for four clients on both runtimes (calculated). The faster ways don't run here.
- **Five kinds end earlier if they reach a number of calls,** the same for every client and in each of the two ways: 5,000 for deleting a product and for taking the next open order, 1,000 for creating 100 products, and 100,000 for creating and for upserting one. Otherwise, a fast client could run out of products to delete, or fill the limited space of PostgreSQL's files. And taking the next open order gets slower with each call, because each passes the rows that are gone, so all clients should make as many. Prisma 7 doesn't reach the 1,000 in five seconds, which does no harm, because nothing gets slower there.
- **One at a time, no client reaches the 5,000 or the 100,000,** because each commit waits [at least 1 ms for the write-ahead log](#what-a-disk-and-encryption-change) (calculated). So a fast client takes more next orders than a slow one, and its figure contains slower calls. But the effect is very small: with `pg`, the median duration rose by only about 3% over 5,000 calls.
- **With ten under way, the 5,000 can be reached,** after about 1 second at the earliest (calculated). A disturbance of the machine weighs more in such a short step. The write-ahead log can be the limit there.
- **In the kinds that write, the tools look more alike than they are.** The same wait, of 1 ms or more, is part of each duration, and with a fast client most of it (calculated). Their CPU time still tells them apart. So whoever shows such a duration [says so](results.md#the-steps-and-what-each-measures).
- **If the process ends or stops answering properly in its warm-up, the client has failed in all these steps.** Later, only the step in which that happens has failed, and those after it are not measured. Both are [as with a server](results.md#when-a-tool-couldnt-carry-the-load).

**Why not only ten at once:** a trial, reading one customer by its id on Node, shows what that would hide. It ran on a shared machine, so the figures are rough:

| CPU time, and median duration | One at a time | Ten under way |
|---|---:|---:|
| `pg` | 0.028 and 0.09 ms | 0.023 and 0.29 ms |
| Prisma 7 | 0.141 and 0.20 ms | 0.040 and 0.42 ms |
| Prisma 8 | 0.189 and 0.23 ms | 0.203 and 1.61 ms |

- **With ten, the duration is mostly waiting** for the other calls, and not the time of the call itself.
- **Prisma 7 joins `findUnique` calls that start at the same moment into one query,** so each of them costs far less. In a shop with little traffic, calls hardly ever start at the same moment.

**The present nightly check and `pnpm compare` stay as they are,** with the same requests and output. They tell the Prisma team whether a build got slower, and find smaller changes than our charts show. So this test needs neither exactness of that kind nor an alarm.

## Cases and new servers

- **Cases** are those in section 2 of the spec. Each belongs to a task, and runs both ways, on small and on large data, in the grown shop if the table says nothing else, in a random order, those that only read before those that write, because the new rows would lengthen the lists. We take the median of 50 answers. The time is divided into as many equal parts, and each request comes at a random moment in the first half of its part. So two requests hardly ever meet. Only where many queries follow one another at a round trip of 5 ms, so that an answer takes 0.3 to 0.7 seconds, are two or three under way at once. Each client runs its cases at the end of the app's test, on the same server, because that is warm. But they run on fresh copies of both shops: in the copies of the steps before, a fast tool has placed more orders than a slow one, and so would read longer lists. The code of most cases isn't warm yet, as they aren't in the mix. So each way first runs for 5 seconds with as many requests as possible, which don't count: 32 at a time, or 4 where the case runs at fewer than 5 requests per second. With 32, those would wait for over 10 seconds and count as failed. A case that writes is warmed up with the same number of requests for every tool, for at most 60 seconds: 500 for the small ones, 100 for those with 100 products, and 150 for the payments. Otherwise, a fast tool would store far more rows, and measure its later cases in larger tables. The long-running transaction comes last.
- **The rate** is 10 requests per second, and lower for all tools and both ways if one of them can't carry that: 1 for the customers with 1,000 orders each, and for the customers without an index on the customer. In both, Prisma 8 needs about half a second for the slowest answer, and without the index so does `relationJoins`. It is 5 for loading 100 products and for the sales of 30 days: 100 upserts take longer than the tenth of a second between two requests, and Prisma 8 needs about that much CPU time to add up 30 days. It is 3 for adding 100 products, because each create in the loop also waits for the write-ahead log. So the loop takes about a quarter of a second at a round trip of 1 ms, and at most about one request in seven still meets another (both calculated). Otherwise, requests would queue, and the result would show the queue. In a trial of every case on Node and on Bun, with 15 answers each and 5 per second for adding 100 products, the app's core was at most 53% busy. A full run has to confirm them. So that the index can be compared at the same rate, the 50 customers with the usual index are measured at 1 per second, too.
- **Five tasks exist only here:** checking out with a payment, adding 100 new products, loading a supplier's price list, importing a customer, and sales by day. For the last four, what a tool's users would write first gets 250 answers instead of 50, so that they have a p95 like every other task. They have no figures under load, because nobody does them many times a second.

| Task | Case | Small and large | Note |
|---|---|---|---|
| Customers with their latest orders | N+1 loop | 10 and 50 customers | |
| | N+1 loop with long histories, and in Prisma 7 also the orders in raw SQL | 50 customers with 1,000 orders each | with every tool, the index on customer and order id, and only at a round trip of 1 ms. Both stand beside the one call in the same condition, which is a case below. The [figures that we have today](#the-loop-and-the-one-call-with-long-histories) are from tries and short runs |
| | no limit | 50 customers with 50 orders each on average, and with 1,000 | this is also the usual cure for the loop. So one sees from how many records on the cure gets slow itself |
| | latest 3 orders in one call, with the index on the customer, and with that on customer and order id | 50 customers with 50 orders each on average, and with 1,000 | with 50 and the first index, it is the task itself. It is measured again here, so that all figures of a pattern come from the same step, with the same requests. The runner creates the second index before the case and drops it afterwards |
| | latest 3 orders in one call, without an index on the customer | 50 customers with 50 orders each on average | as after moving from Prisma 7. `pg` reads the customers and then the orders of all of them here, in two statements, because that is much faster. The runner drops the index and creates it again |
| Category | no limit | a category with 500 products, and one with 2,000, which the traffic never asks for | |
| List all orders | later page | page 2 and page 1,000, of 20 orders, each with its customer | by offset, and with a cursor. With Prisma 8, also the ids of the page first, because it looks up the customers of the skipped orders. `relationJoins` in Prisma 7 does so, too, but isn't measured here: the spec advises `relationLoadStrategy: 'query'` for such a page, which then takes two statements, as in plain Prisma 7 |
| | 50 concurrent lookups | the customers of 10 and of 50 orders | |
| Find an order | missing index | 50,000 and 550,000 orders, in the young and in the grown shop | on the tracking number. A foreign key wouldn't do, because Prisma 8 creates an index for it by itself, and Prisma 7 doesn't |
| Check out with a payment | long-running transaction | 10 and 50 checkouts per second | see below |
| Add new products | create in a loop | 10 and 100 | most loops in real code write |
| Load a price list | bulk upsert | 10 and 100 | about half of the products exist already. Both versions of Prisma also send the one SQL statement of `pg`, through their call for raw SQL |
| Import a customer | nested create | 2 and 20 orders | |
| Sales by day | adding up in the app | the last 7 and 30 days, 3,360 and 14,400 orders | days are those of UTC. In a try on PostgreSQL alone, the statement took 32 ms for 43,200 orders, so the database will do most of the work with every tool |

- **The long-running transaction:** the checkout calls a payment service that answers after 300 ms. The service is a timer in the app. In the slow way, one transaction creates the order, reduces the stock and waits for the service. In the better way, a short transaction creates the order as unpaid and reduces the stock. Then the app calls the service, and a second short transaction marks the order as paid, or cancels it and gives back the stock and the cart. So nobody pays for something that is sold out, and no connection is held meanwhile. Calling the service before any transaction would be simpler, but a customer could pay and get nothing. At 50 checkouts per second, the slow way would need 15 connections, and there are 10. They carry at most 33 per second, so the queue grows while the load lasts, until requests fail because they have waited too long. So each figure of this case names the 30 seconds and the share of failed checkouts. Meanwhile, 10 product pages per second are sent, and their response time is the result, with the number of requests that fail. Here, a failed request is a result, and doesn't make the test invalid. Each of the four runs takes 30 seconds.
- **The cases with many queries** (loops, lookups by id, upserts, nested create) also run with 5 ms distance, both ways, on the large data only.
- **We record** the response times, the CPU time of the process, and the time in the database that PostgreSQL reports, because each way runs alone. The time of a case isn't divided any further.
- **New servers:** 20 starts of each client, with the app bundled into one file, from starting Node to the first answer that needed the database. How long a server takes to reach its normal speed follows from the warm-up in the app's test. Lambda and Vercel add a start-up time of their own, which we don't measure.
- **Time:** the patterns take about 95 minutes on one runtime (calculated): 20 to 22 for each of the four servers with plain calls, 4 for `relationJoins`, and about 5 for what happens between the cases. The time for the new servers isn't calculated yet ([the whole night](#where-the-tests-run)).

## Queries, and where the time goes

A separate pass without timing records what PostgreSQL received for each task, each case and each single call, on each size of the data. Only one runs at a time. We keep the SQL, the number of statements, how many stand in the longest chain in which each waits for the one before, how many rows the database looked at, how many rows and bytes it returned, and how many records these hold. In a night, this takes about two minutes for the ten everyday tasks with their better ways (calculated). Every statement counts, also `BEGIN`, `COMMIT`, savepoints and the login check. That check reads the session by its token, in one query with every tool.

**How we find the longest chain:** in this pass, a small program of ours stands between the server and PostgreSQL, and holds each answer back for 10 ms. A statement that needs an earlier answer can only be sent after that one has arrived. One that doesn't is sent before. So a chain can't be found too short. It could be too long if the app stood still for 10 ms between two independent statements. So each request is counted twice, and the shorter chain is taken. A round trip that only prepares a statement isn't in the chain, and would show in the rest of the time. With 20 ms instead of 10, all chains were the same. In every run, PostgreSQL counts the statements, too, and if the two numbers differ, there is no figure.

**What is counted:** every task. If the number of statements depends on the size of the task, which is what its definition leaves open, each size is counted by itself. For the checkout, that is a cart with 1, 2, 3, 4 and 5 items. For "add to cart", it is a product that is not yet in the cart and one that is, because Prisma 8 then sends one statement more. "My orders" is counted only for a customer with about the average number of orders. For a customer without any, Prisma 7 sends fewer statements. In the young shop, that is one customer in ten, so there the distance of Prisma 7 comes out a little too long, by about 0.2 ms of 8 (calculated). In the grown shop, hardly any customer is without orders by then, because the checkouts of the steps before have given them some. Each record names the request that was counted, because another one can give other rows: the category is counted at page 3, for example, and [the figures of the category page in the spec](spec.md#3-pg-and-prisma-7-beside-every-result) are for page 1.

**To see whether a tool loads too much, compare the records that it loads with those in the server's answer.** We store both by model, such as 50 customers and 135 orders: those loaded for each statement, and those in the answer once for the request. With the data of a full run, in the grown shop:

| Records loaded (rows, bytes) | In the answer | `pg` | Plain Prisma 7 | Prisma 7 with `relationJoins` | Prisma 8 |
|---|---:|---:|---:|---:|---:|
| Product page | 8 | 8 (1, 2,778) | 8 (8, 2,425) | 8 (1, 2,861) | 8 (1, 2,896) |
| Category, page 3 | 40 | 40 (1, 3,641) | 40 (41, 2,859) | 40 (21, 2,779) | 40 (21, 2,819) |
| My orders | 72 | 72 (11, 3,976) | 72 (74, 3,331) | 72 (12, 3,774) | 72 (12, 3,991) |
| Customers with their latest orders | 185 | 185 (51, 25,098) | 2,550 (2,551, 234,886) | 185 (51, 26,403) | 185 (51, 26,808) |
| Checkout of 3 items | 1 | 1 (2, 164) | 12 (13, 417) | 12 (7, 523) | 8 (3, 481) |
| The same [with fewer calls](#a-transaction-with-several-statements) | 1 | | 8 (9, 368) | | 8 (3, 495) |
| The same in the steps of Prisma | 1 | 7 (5, 306) | | | |
| Next order to pack | 1 | 1 (2, 174) | 2 (3, 191) | 2 (3, 191) | 2 (3, 191) |
| The same in one statement | 1 | | 1 (2, 174) | | 1 (2, 174) |

An empty cell means that we don't measure this way. In all but the product page and the category, the login check also loads the session, with every tool. Its row and bytes are included here, and its record isn't. In my orders, Prisma 8 and `relationJoins` have one row more than `pg` for the total number of orders, which `pg` returns within each row.

**If a tool loads more records than the answer has, there can be three causes:**

- **It loads what the task doesn't need.** For the customers, the answer has 135 orders, the latest 3 of each except for 5 customers without any. Prisma 7 loads all 2,500 of them. In the young shop, it is 500 for 120.
- **It does in steps or in the app what another does within one statement.** In the checkout, both versions of Prisma read the cart with its 3 items and their products, because the app works out the order. `pg` does that within its one statement. That can be right, as here, or a mistake, as adding up all orders for the sales by day. In the same way, both versions first read the id of the next order to pack, and look up the product before they add it to a cart.
- **It gets the same record twice.** In the checkout, Prisma 7 reads the new order again after the nested create, and gets each product a second time from `update()`. Of these products, only the id comes back. So the 12 records of plain Prisma 7 have fewer bytes than the 8 of Prisma 8. With fewer calls, it gets nothing twice.

**How records are counted:**

- **A plain column:** with each result, PostgreSQL says from which table a column comes. So a row with columns of a table is one record of that model.
- **Related records as JSON:** their column has the name of a relation, and the Prisma schema says which model that is. So each object in it is one record, also if it stands within another one. The category page of `pg` gets its products as JSON without a row of a table around them, so there the tests name the model themselves.
- **Counts, sums and groups** are computed values, and no records.
- **A record counts once, whether all its columns are loaded or one,** and a record that is sent twice counts twice.
- **If something can't be explained this way,** the request gets no number of records, and a message says so. Its other counts and its times stay. The night is then reported as having a problem. One case would be missed without a message: a single related record of which all fields are unknown, because it looks like a computed value.
- **Those in the answer aren't called "needed",** because an app may have to read more than it shows, such as the cart.

**The rows can't be compared.** `pg`, Prisma 8 and Prisma 7 with `relationJoins` can get related records as JSON within the row of their parent, and plain Prisma 7 gets each as a row of its own.

**The bytes show whether a tool loads columns that nobody uses,** which the number of records can't show:

- **For the same records, a difference of up to about a quarter, compared with `pg`, says nothing.** In six tasks, each tool gets the same records: the product page, the category, my orders, all orders, an order by its tracking number, and customers with what they spent. There, the bytes lay between 24% below those of `pg` and 17% above, in both shops. One reason is that JSON repeats the name of each field for each record. So somewhat fewer bytes don't show that a tool loads less, either.
- **A larger difference is a reason to look at the columns in the SQL.** In Prisma 7's checkout of 3 items, `update()` returned each product with its description, until [the shop's code asked only for the id](#a-transaction-with-several-statements). Those were 1,979 of 2,351 bytes, and the number of records is the same without them.
- **Which bytes:** those of each row as PostgreSQL sends it. These are its values, and a few bytes for the row (7) and for each value (4). The description of the columns doesn't count.

**What a reader may rely on:**

- **The SQL, the number of statements, the longest chain, and the records, rows and bytes returned** follow from the code, the data and the versions, and not from how fast a machine is. They were the same each time that we counted, on one machine, with two exceptions: statements that are sent at the same moment can swap places, and the bytes of a checkout differ by one or two, because the time of the new order isn't always equally long. A short run has other data, so its bytes differ by up to about 5%. Only the chain can come out too long, if the app stands still at the wrong moment in both counts.
- **The rows looked at** hold only for these data and for the plan that PostgreSQL chose. It chooses by statistics from a random sample, so it can take another plan in another run. They also depend on how many open orders the shop was filled with, which differs between a full and a short run: the next order to pack, prepared, looks at 400,015 rows with the data of a full run, and at 500,015 with those of a short one. That is about the number of orders that are no longer open, which it passes over. So each record has the number of open orders. Rows that a filter removes count, too, and what a foreign key checks inside PostgreSQL doesn't. Each request is sent 12 times before it is counted, because PostgreSQL may change the plan of a prepared statement from the sixth time on.
- **The division of the time,** described next, is rough if it comes from a short run with about 15 answers for each request.

**At 10 requests per second, we divide the response time of each request** into three parts and a rest. This comes from the step in which each request runs alone:

| Part | How it is worked out |
|---|---|
| Distance | the longest chain, times the round trip that we measured before and after the step (the mean of both). If a task is counted in several sizes, the mean of their chains, each counted by its share of these requests |
| Database | the time that PostgreSQL reports for planning and running the statements |
| App | the CPU time of the server's process |
| Rest | what these three don't explain. In the three tasks that write, about 1 ms of it (calculated) is [the wait for the write-ahead log](#what-a-disk-and-encryption-change), which PostgreSQL doesn't count as time of a statement |

- **All are means,** because medians don't add up. So the whole differs from the median that other results show.
- **The distance uses the measured round trip,** and not the 1 ms that we add, because a statement really waits that long. In the first whole night, it was 1.09 to 1.15 ms. It is the time of the smallest query, so up to 0.3 ms of it are the work of PostgreSQL and of our own program, and the distance is somewhat too long. With 13 statements in a chain, the additional 0.1 ms alone makes over 1 ms. So a small rest doesn't prove that nothing is missing.
- **The rest** was 0.2 ms in the median of the 304 cases of the first whole night, such as for the request's way to the server and back. It was less than zero in 74 of them, by up to 0.9 ms or 23% of the response time, because the other parts also count work that no answer waits for, such as collecting garbage between two requests, and the database's time counts twice while two statements run at once. So no chart adds the parts up to one bar, and the text says so where the rest is below zero.

**What Prisma adds** is the difference from `pg` in all three parts, so statements that it sends in addition count as Prisma's. We store what the parts are worked out from, and the response time.

## Pauses

For each client and load, we record every stretch in which answers came over 30 ms later than is typical for that request: its start, its length, and how many answers it delayed. Results give the number of stretches per minute and their median length, except at 80% of the maximum, where the stretches only decide whether the server held the load. The longest isn't shown, because it can come from the machine.

In the three long trial runs at 400 requests per second, 300 s per client, Prisma 8 had 36 to 41, with medians of 103, 128 and 143 ms; Prisma 7 had 42 to 53, with medians of 38, 39 and 47 ms; `pg` none. These are stretches with answers over 30 ms. They include the time in which the queue empties. Garbage collection probably explains most of them. At 100 per second there were hardly any.

## Answers

Every client's answers, and the rows that it stored, are compared with those of `pg`, before and after each test, because a client that answers wrongly may look fast.

Every client does the same work: in all tests but that of memory, each has its own copy of the database, each checkout takes a cart that hasn't been used, stock never runs out, and an empty cart counts as a failed request.

**Carts have 1 to 5 products, 3 on average,** because a tool may keep something for each new size of a write, and with 3 items every time, such a memory leak would stay unseen. The number follows from the cart's own number. So the same checkout has the same items with every client and in every run, and the answers can be compared. Queries are counted for carts with 1, 2, 3, 4 and 5 products, and each number is stored. Each size is a fifth of the checkouts, and [the division of the time](#queries-and-where-the-time-goes) uses these shares.

## When a test has no result

- **A client answers wrongly:** it gets no result for that call or request, nor for the mix. If only a better way of a single task answers wrongly, only this way gets no result.
- **Requests of a client fail, or its server ends or never starts:** that is its result, and no missing night. If the servers of `pg`, Prisma 7 and Prisma 8 all don't start, and no other does, the test itself has failed. Up to 1% of failed requests, the figures count, and the share that failed stands beside them. Above that, the client has no response time or throughput for this step that night, but the result says how many requests failed, and on how many of the last seven nights. In the median, such a night [counts as worse than every measured one](results.md#when-a-tool-couldnt-carry-the-load), and so does one on which the load was above 80% of the client's maximum. Only from four of the seven on does it say that the client fails at this load, because [a disturbance of the machine can be enough](#the-apps-test) for a single night. That holds for every load. The other clients keep their results.
- **A build of Prisma can't be installed:** it has no result that night, with this reason, and its median skips the night. The other clients are measured.
- **The test itself fails,** because `pg`, Prisma 7 and Prisma 8 all failed and nothing else worked, `pg` answered wrongly, or there was an error that isn't the client's: this step has no result that night. The median skips the night. If [the last 14 nights](results.md#when-a-tool-couldnt-carry-the-load) have no valid one, the line has a gap. This follows from the records by [a fixed rule](results.md#when-a-tool-couldnt-carry-the-load), and never from a person. A person can only [withdraw a step](results.md#when-a-night-turns-out-to-be-faulty-later), for all clients at once.

Nothing is repeated, and everything else is published, also when it is surprising.

## When results are missing

The program that publishes runs every morning on another machine, because the one that measures may have failed. It opens an issue in `prisma/benchmarks` if a night is missing, ended early or has wrong answers, and closes it when a later night is as it should be. If this program itself stops, a small daily workflow on GitHub has to notice: it opens an issue if the newest results are over two days old. That workflow doesn't exist yet. The issue is assigned to the login in the variable `NIGHTLY_ASSIGNEE`, as today.

## Where the tests run

**On an ordinary virtual machine that shares its processor with other programs,** without cores of its own. So these make the results move, and a comparison from a single night can be wrong. In two full runs, one after the other, half of the maximum throughputs differed by up to 19%, a tenth by over 53%, and one by 82%. Prisma 8 had 0.73 times the maximum of Prisma 7 for the mix in the first run, and 1.18 times in the second. Its processor is an AMD EPYC 9254.

| It needs | For what |
|---|---|
| 4 virtual CPU cores | one for the app, two for PostgreSQL, one for the load generator, the runner and the system |
| 12 GB of memory (calculated) | the web server up to 2 GB; PostgreSQL's files up to 4 GB, which is their limit, as the originals of both shops and one copy of each exist at a time (`pg` took at most 3.3 GB in a trial of the cases that write, 2.1 of them for the write-ahead log); its buffers 1 GB; all else about 2 GB. That is about 9 GB. The test of memory runs eight servers at once, but on one database, and needs about as much. In the first whole night, which had neither the cases nor the test of memory, at least 5.6 GB stayed available, and PostgreSQL's files took at most 2.5 GB |
| 50 GB of disk | builds of Prisma, containers, results |
| Root | setting the machine up, and a small service that cuts off the internet for the tests. Nothing that is installed or measured runs as root |
| Outgoing internet | installing the builds. It is cut off before the measuring begins |

**Nothing of a night runs as root,** because it runs the newest builds of many packages by others. They all belong to a user without administrator rights: the installing, the servers, and PostgreSQL in a container of Podman. This user can also add the distance to the database, with `tc netem` in the network of that container. The machine has no key and publishes nothing. Another one fetches the results, checks them and publishes them.

**Nothing stands between the tools and PostgreSQL.** Without root, Podman leads connections from outside into a container through a program of its own, and that slowed `pg` down more than the others. So the servers, the load generator and the runner run inside the network of PostgreSQL's container. It has no way out, which also keeps the tools from the internet. In three short runs of each, the maximum throughputs agreed with those under Docker as far as such runs can tell: in the median of its tests, `pg` was 1% lower on Node and 4% higher on Bun, and the ORMs were between 6% lower and 1% higher. Whether the ORMs lose a few percent in this arrangement is open. Full runs have to show that before a comparison to cite is published.

**Runs with different container engines or networks, or with another length of [a write of the write-ahead log](#what-a-disk-and-encryption-change), never go into one median,** because that changes the results, and not for all tools alike. Each run stores all three. If one of them changes, the lines in the charts begin anew. A new version of the same engine doesn't begin them anew, and is only marked. Each step also stores how busy the core of the load generator was with everything that ran on it, because that can hold a tool back when the core is full.

**How many nights a comparison needs** follows from the nights themselves. For versions that haven't changed, we work out how far the ratio of two tools still varies if it comes from the medians of three, seven or fourteen nights. The seven nights of the charts are where we start, and may change.

**A first estimate: medians of seven nights show large differences, and not changes of around 10%.** We drew runs at random from seven full runs and compared two such medians. In 9 of 10 cases, the ratio of Prisma 8 to Prisma 7 at the maximum differed by less than 13%, and that of Prisma 8 to `pg` by less than 10%. For less than 10% between the two versions of Prisma, about ten runs are needed. The same runs gave [the limits](results.md#when-a-tool-counts-as-faster-or-slower) from which a tool counts as faster or slower. They ran one after the other within 13 hours, with Docker, released versions and three tasks in the shop. So they don't show how one day differs from the next, and both are worked out again from seven real nights.

**Whether the measuring notices a slower build** is tested with a build of Prisma 8 that we made use 25% more CPU time ([the second acceptance criterion](spec.md#10-acceptance-criteria)). This test uses the whole traffic, because the maximum of a request alone varies too much, and a runtime with which the app limits the maximum of Prisma 8. Where the connections or the database limit it, more CPU time lowers the maximum less, and the test would say nothing about the measuring. If the connections limit it on both runtimes, both builds get more connections, for this test only. At least 13% lower is asked for, because that is where [the limit of 15%](results.md#when-a-tool-counts-as-faster-or-slower) begins: the larger maximum is then 1.15 times the smaller.

**Rejected:** GitHub's free computers, because several of them for a few hours every night would be an unfair load on a free service. They also differ from night to night, by up to 2.8 times in speed. Compute itself, because it runs apps on Bun only, and we need Node, too. The shop may run there later, as a separate result that resembles production.

**The night** runs one test after the other, because two at once would disturb each other:

| Test, on Node and on Bun together | Time (calculated) |
|---|---:|
| The app: four clients, and three faster ways | 4 h 51 min |
| Single calls | 35 min |
| Cases | 3 h 10 min |
| New servers | not calculated yet |
| Memory, all at once, and the exports | 1 h 30 min |
| Installing, seeding, checking, counting queries | 25 min |
| **All, without the new servers** | **about 10 h 40 min** |

**About 1 h 20 min are left until the limit of 12 hours,** at which the night is stopped. The new servers have to fit into that. Without single calls, memory and the exports, a night takes about 8 h 35 min, with about 20 minutes between all steps. That is a little more than the rows add up to, and the total includes it. No full run has had all cases yet, and on Bun, the last five tasks have run only in a trial, so the time isn't confirmed. Only the first row is: the first whole night ran it, with starting the servers, counting their queries and checking their answers, in 4 h 57 min.

The app's row includes the pauses between its steps, about half a second each. Starting its servers, counting their queries and checking their answers takes about 4 minutes, and belongs to the row with 25. In this, a server that has better ways of single tasks is asked everything twice, once in these ways, which takes about 6.5 s more for each server.

**Nothing else runs in the virtual machine beside the tests,** and updates of the system are made by hand, one at a time. The chart marks each. Each result names the processor, kernel, runtime, PostgreSQL, its settings, and the engine and network of its container.

**No code from outsiders runs on the machine.** Anybody can open a pull request in this public repository, so its checks run on GitHub, and of this repository, the machine runs only what has been merged. The tools are measured without access to the internet.

**If the machine has to be replaced,** a script in the repository sets up a new one, and the chart marks the change. Published results stay.

## Bun

It needs a pinned version of Bun, a way to start each app with it, and memory and processor time read from the operating system, because Node's own settings and records don't exist there. `pg`, Prisma 7 and Prisma 8 give correct answers on it for all ten everyday tasks. Every test runs on Bun as on Node, because Prisma's own platform runs apps on Bun.

## Later

| What | Why not from the start |
|---|---|
| Prisma with middleware, with hooks, or with a tracing tool that wraps `pg` | Each is a client of its own, and lengthens every test. They are the first addition, because a wrapped `pg` takes another path through Prisma that nothing measures |
| Where the time goes inside Prisma | A profile can show it on demand. It isn't exact enough to be judged every night |
| Node.js 22, Supabase roles | Each would repeat every test. The people who improve Prisma 8 need them least |
| MongoDB, MySQL, MariaDB, SQLite | At Early Access. Each needs its own raw driver, its own app and more hours of the night. The results name their database, so that they can be added |
| Other tools | Left out by the brief for now |

## Files

The results are public files with a fixed address, one set for each night. **What a record holds is described in one place, [results.md](results.md),** and the tests deliver exactly that. The records are kept for good, because a night can't be measured again. How they are stored and queried for the page is designed together with the page. The branch `nightly` stays as it is, because the present check reads its files there and fails on others. The trial nights of the shop have a branch of their own, `shop-nights`.

The first whole night had 1,774 records in a file of 3.4 MB. It didn't have the cases, single calls, new servers and memory yet, which add more.

**Kept for a week on the machine:** the logs of the servers and of PostgreSQL, to look into a test that failed.

`pnpm measure` runs the app's test on Node with `pg`, Prisma 7 and the last release of Prisma 8, in about 1 h 15 min: in the first whole night, these three servers took that long, with their better ways of single tasks. The cases aren't part of that time. Options add them, Bun and the other tests. It needs Linux, four CPU cores, and Docker or Podman, and may ask for administrator rights to add the distance to the database.

**Somebody else's run agrees with ours** if each tool sends the same number of queries, and the maximum throughput of Prisma 8 for the whole traffic on Node, with a round trip of 1 ms, as a percentage of that of Prisma 7, is within 30% of ours. For example, if ours were 50%, then 35 to 65% would agree. The runtime and the round trip have to be the same, because the percentage is another one with 5 ms, where [the connections limit every tool](#the-apps-test). The limit is this wide because their processor is probably another one: in the trial, the percentage lay between 40 and 55%. That was with fewer tasks. In the first whole night, it was 84%, so whether 30% is the right width has to be looked at again with seven nights.
