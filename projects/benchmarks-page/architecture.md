# Architecture: how we measure

*Details of [spec.md](spec.md) for those who build and maintain the tests. "The trial" is [our trial on GitHub's computers](../../trials/api-server/README.md), with a simpler shop. "Calculated" marks what nobody has measured. The first tests may correct every number here.*

## Words used here

- **Tool:** `pg`, Prisma 7 or Prisma 8. A **client** is one version of a tool in one way of writing, such as Prisma 8.0.1 with ordinary calls.
- **Noise:** how much a result varies by chance. The charts show it, because `pg`, Prisma 7 and the last release of Prisma 8 stay the same from night to night.
- **Kind of traffic:** the *mix* is the nine tasks of the shop's traffic with the shares in the spec. It is used for response time and for throughput. Each task also has its own results. A *request* is one call of a task over HTTP.
- **`dev`:** the newest build of the `main` branch of `prisma/orm`. It isn't released.

## Parts

| Part | Responsible for |
|---|---|
| Shop app, one per client | Answering the requests and cases over HTTP, with `node:http` on Node and `Bun.serve` on Bun, the web server that each runtime has |
| Calls, one file per client | The same queries as functions, one for each task, used by the app and by the test of the single calls. The code that results show is taken from here |
| Runner | Starting the database and one client after the other, checking answers, keeping the raw samples |
| Load generator | Sending requests on schedule, and timing each answer |
| Recorder | Checking that a test has a result, publishing. It runs none of the measured packages |

They live in `prisma/benchmarks`, beside the [present nightly check](../../README.md#every-night), and use what it has: installing builds, comparing answers, resetting rows, and opening issues.

## Why these tasks

**A task is there because a shop needs it.** The needs come from the code of Spree, Saleor, Bagisto and WooCommerce, from 8 Rails and 8 Django apps, and from what people work around in Prisma 7 ([research](../../trials/application-queries/README.md)). A count of calls in apps on Prisma 7 can't decide it, because it doesn't show what only Prisma 8 makes easy.

- **The rating is stored with the product,** as most shops do that show one. It isn't an average worked out for each page.
- **Products have no variants,** which real shops have. Price and stock stand with the product, which keeps the checkout simple.
- **Checkout needs no row lock.** One statement reduces the stock, and a check in the database refuses to sell more than there is. Row locks are measured in "Take the next order to pack".
- **Packing has no larger share than checking out,** because no more orders are packed than placed.

**Search belongs in the traffic as long as it doesn't mostly time PostgreSQL.** All tools search with `ilike` (`contains` in Prisma 7) on a trigram index, in a catalogue of 5,000 products. The full-text search of PostgreSQL isn't used, because it is a preview feature in Prisma 7. In a first try, on another machine, PostgreSQL needed about 0.9 ms for a search with its total number, 0.2 ms for a category and 0.1 ms for a product page. At the shop's shares, that is about 0.3 ms for each request, so its two cores would carry at most about 6,500 requests per second. In the trial, on other processors and with other requests, Prisma 7 carried 1,400 to 3,300, Prisma 8 700 to 1,400, and `pg` 2,600 to 7,500.

- **For Prisma, we expect the app to be the limit.** The rule, fixed beforehand: when the shop is built, we measure the maximum throughput of the mix with 1 ms distance on our machine. If the database sets the limit for Prisma 7 or Prisma 8, on Node or on Bun, search leaves the mix, keeps its own result, and its 25% go to the category. What we found is published with the shares.
- **For `pg`, the database may be the limit.** Its maximum throughput is then marked "at least", and Prisma is further behind than the percentage shows. What Prisma adds is then read from the CPU time for each request, which doesn't depend on the limit. For the same reason, runs by others are compared by the ratio of Prisma 8 to Prisma 7, and not to `pg`.

**Rejected as the app:** the ten requests of the present check alone, because each makes a single call; and one of the 19 open-source apps, because we would have to port it to every tool.

## Clients

Every test has four clients: `pg`, Prisma 7, the last release of Prisma 8, and `dev`. Each runs on Node and on Bun. A new release of a tool replaces the one before, the chart marks the day, and the medians begin anew. The app also has three faster ways, which stand beside the main results:

- **Prisma 8 with its reads prepared.** Writes made with the ORM can't be prepared.
- **`pg` with prepared statements,** by giving each query a name. In Prisma 8.0.1, a prepared query also becomes a named statement in PostgreSQL. So `pg` needs the same, or it wouldn't show the upper bound.
- **Prisma 7 with `relationJoins`,** for the tasks that load related records: product page, category, search, customers with their latest orders, my orders, add to cart and checkout. The preview feature is set when the client is generated, so this is a server of its own. At its end, it also runs the case of the latest 3 orders in one call.

Prisma 7's package for PostgreSQL also has an option for named statements (`statementNameGenerator`). Its documentation doesn't teach it, so we don't measure it.

- **`pg` is written as an experienced developer would write it by hand,** in one statement where good SQL allows it, because it shows how fast the work can be. If Prisma beats it for a week, our `pg` query is poor, and we correct it. `pg` stands for how fast the work can be without Prisma, and as the driver that Prisma uses by default, it shows what Prisma adds. Looking for a faster driver isn't part of this project.
- **All builds of Prisma 8 run the same code,** which may use only what the last release has. If a new release brings a better call, the app uses it from then on, and the chart marks the day.

## What we checked about Prisma 7 and 8

We made these calls once on 31 December 2026 on PostgreSQL 18, with Prisma 7.10.1 and 8.0.1, and read from the database what they sent. `BEGIN` and `COMMIT` count.

| Call | Prisma 7 | Prisma 8 |
|---|---|---|
| Create a customer with 20 orders of one item each | 44 statements | 43 |
| The same without items | 5, the orders in one statement | 4, the orders in one statement |
| 50 customers with the latest 3 of their 5 orders | 2 statements, all 250 orders read | 1 statement. The database returns only what was asked |
| The same with the sum, from an earlier trial | one more statement (`groupBy`), merged in code | the same 1 statement (`combine`) |
| Latest order of 50 customers with 5 orders each | `distinct`: 1 statement, 250 rows read, 50 returned | `distinctOn`: 1 statement, 50 rows read |
| An order with its customer and items | 3 statements | 1 |
| 100 records by id at the same time | 1 statement (`findUnique`) | 100 |
| Upsert of 100 records in a transaction | 102 statements | 102 |
| Create 100 rows with the bulk call | 1 statement | 1 |
| Take the next free row | no call in its documentation. The app uses `$queryRaw` with the same `FOR UPDATE ... SKIP LOCKED` in a transaction (not tried yet) | 1 statement with `FOR UPDATE ... SKIP LOCKED`, in a transaction |
| The customer list, [with this code](../../trials/prisma-8-first-results/README.md#one-call-50-customers-with-their-latest-3-orders) | 2 statements, 300 rows read. With `relationJoins`, 1 statement, 50 rows | 1 statement, 50 rows read. Same data in all, also with SQL |
| The same list with the sum of all orders | 3 statements, 350 rows read | 1 statement, 50 rows read. Same data, also with SQL |
| Loop over 10,010 rows that stops after the first | no such call | all 10,010 read by default, 100 with the option `cursor` |

"Rows read" here means rows that the database sent to the tool. The tests also record how many rows the database itself had to look at.

**From the documentation only, not tried:** `nativeDistinct` moves `distinct` into the database, and Prisma 7 has no sum or average inside `include`. Of the shop's tasks, customers with their latest orders and the checkout exist in all three tools, and a product page without pictures and reviews.

**A list with a count isn't new in Prisma 8.** Prisma 7 can do that in one call with `_count`. A list with a sum or average is.

**Transactions,** tried once with Node 24 and each tool's defaults:

| | Prisma 7 | Prisma 8 |
|---|---|---|
| A transaction that waits between two queries | 4 s: succeeds. 7 s: the next query fails, because the limit is 5 s | 7 and 70 s: succeeds |
| All 10 connections are taken: a new transaction | fails after 2 s | fails after 20 s |
| All 10 connections are taken: a single query | was still waiting after 29 s, and succeeded when a connection was free | fails after 20 s |

## Customers with what they spent, in SQL

This is what `pg` sends. Prisma 7 needs `findMany` and `groupBy`, and Prisma 8 one call with `combine`. In this form, it hasn't been tried yet.

```sql
select c.*, total.orders, total.cents
from (select * from "Customer" where id > $1 order by id limit 50) c
cross join lateral (
  select count(*)::int orders, coalesce(sum("totalCents"), 0)::bigint cents
  from "Order" where "customerId" = c.id) total
order by c.id
```

## Who causes a slow pattern

The spec compares Prisma's SQL with SQL that a developer would write to return exactly what the app's calls ask for. Calls that the app makes at the same time count together, because Prisma could batch them. Calls of which each waits for the one before don't, because Prisma can't know what comes next. We tested the rule on the ten patterns and on three others:

| Pattern | Would hand-written SQL do clearly less work for the same calls? | Has Prisma a better call, or is an index missing? | Cause |
|---|---|---|---|
| N+1 loop that reads | no, the calls come one after the other | yes, one call that includes the orders | the app |
| N+1 loop that writes | no, the same | yes, a bulk create | the app |
| List, or all related records, without a limit | no, all rows were asked for | yes, a limit | the app |
| Filter without an index | no | an index is missing | the database schema |
| Later page by offset | no, an offset was asked for | yes, a cursor | the app |
| Concurrent lookups by id | yes, one query for several calls at the same time | | Prisma 8 lacks batching |
| Bulk upsert | yes if the calls are made together, no if one after the other | no | Prisma lacks a feature in both cases |
| Latest 3 orders of many customers, Prisma 7 | yes, for a single call | | Prisma 7 is inefficient |
| Nested create | yes, 5 queries and not 43, for a single call | | Prisma is inefficient |
| **Transaction that waits for another service** | no | no | **the rule gives a wrong answer:** "Prisma lacks a feature" |
| *Not in the spec:* only the latest order (`distinct`), Prisma 7 | yes, for a single call | | Prisma 7 is inefficient |
| *Not in the spec:* reading all columns when three are needed | no | yes, `select` | the app |
| *Not in the spec:* customers with the sum of their orders, Prisma 7 | no, neither of its two calls can be better | no, `include` has no sum | Prisma 7 lacks a feature. Prisma 8 has it |

**The rule covers only what queries cost.** A transaction that waits costs others the connection, and not work in the database. What stands between its queries is the app's code, so the cause is the app. Whether a tool protects the app from it is a fact beside that, and no part of the cause: Prisma 7 ends a transaction after 5 seconds, Prisma 8 doesn't (see "Transactions" above), and neither does `pg`.

**A later page can still show a fault of Prisma's.** One author found a deep offset with related records slow in a release candidate of Prisma 8 (8 ms, against 0.75 in Prisma 7). If the SQL of 8.0.1 does more than a developer's would, the cause changes. In Prisma 7, a cursor was reported to read almost the whole table, so the better way has to be checked there, too.

In GraphQL, each resolver knows only its own record, so a call with a list of ids wouldn't even fit there.

## Conditions

The rule is to use what users have by default. These are all the choices that touch it. "Before the nightly run" means once, while we build the tests.

| Setting | We use | Users have | Effect, and how we know |
|---|---|---|---|
| V8's memory reducer (`--memory-reducer`), which throws away optimised code when a server is quiet | on | on | See "One server at a time" |
| Connection pool | 10 | 10, in all three tools | With 10, `pg` carried 2, 4, 7 and 8% less than with 30 in four side trials, and Prisma 8 no clear difference. Shop requests send more queries, so the pool may hold `pg` back more. Each limit says whether the connections set it, and `pg` is then marked "at least" |
| Cores for Node | 1 of the virtual machine's 4 | often 1, such as Vercel's default | With two, in one run, Prisma 8 had 52 answers over 30 ms instead of 186. The results say that there is one core |
| Memory for the web server | 2 GB | 2 GB is Vercel's default for one core | Node adapts its garbage collection to it, so another size gives other pauses |
| PostgreSQL's files | in memory | on a disk | Commits don't wait for a disk. This shortens writes for all tools alike, so it makes Prisma's part of the time look larger, not smaller. Measured once, before the nightly run |
| Encrypted connection | no | mostly yes with managed databases | Costs each tool CPU time, and round trips when connecting, so also at the start of a server. Measured once, before the nightly run |
| PostgreSQL's settings | 1 GB of buffers, automatic vacuum off | vary | Same for all tools. Every client gets fresh rows, so there is little to vacuum |
| Telemetry of the tools | off | on | Our rule. As far as we know, only the command line tools send any. Before the nightly run, we check that the clients send nothing while they serve |
| Framework, rendering, validation | none | yes | A real app needs more CPU time per request, the same with each tool, and carries less traffic. The results say so |

What departs, and by how much, is part of each result. Files in memory keep the speed of a shared disk out of the results, and an unencrypted connection keeps the setup simple. Both are tested once. If one changes the order of the tools, or a result by over 10%, the nightly run uses a disk, or encryption.

## The app's test

One client after the other, on Node and on Bun, in a new random order each night. Each gets a new server and a fresh copy of the database, runs through all steps, and is stopped.

| Step for each client | Time |
|---|---:|
| Warm-up with the mix, as many requests as possible | 240 s |
| As many requests as possible, with 32 always under way: the mix with 1 ms and with 5 ms distance, then each of the eleven everyday tasks alone, with 1 ms | 150 s |
| The mix at 100, 200 and 400 requests per second, as far as this is within 80% of the client's maximum | 180 s |
| The mix at 80% of the client's maximum | 60 s |
| 10 requests per second, each of the eleven everyday tasks alone for 30 s, in random order | 330 s |
| The same with a tenth of the data, 25 s each | 275 s |
| The cases, see "Cases and new servers" | about 11 min |

**The eleven everyday tasks** are the nine of the mix, and two of the staff that aren't in it: list all orders, and find an order by its tracking number.

**Left out, as the spec says:** the three faster ways run only with as many requests as possible, and at 10 requests per second. Prisma 7 with `relationJoins` also runs one case.

- **Why four minutes of warm-up:** in an earlier trial, Prisma 8 needed up to three minutes of load until its CPU time per request stopped falling. We record this course for each client. From it follows how long a new server takes to reach its normal speed.
- **The mix comes before the single requests,** so that the highest memory at the maximum is that of the mix, and not of one large request before it.
- **A load above 80% of a client's maximum** isn't measured for it, and the result says so. The client may still be able to answer that many: with a maximum of 450 requests per second, 400 is possible, but slow.
- **Why 80%:** it is each client's own maximum, so the traffic differs between tools. It shows where a server begins to slow down. At 100%, requests queue up without end.
- **CPU time for each request** comes from the steps in which it runs alone, at its maximum and at 10 requests per second. When the requests are mixed, only that of the whole process is known. It shows in which task a version gained.
- **Why one request at a time at 10 requests per second:** the server is almost always idle there, so the requests hardly influence each other, and in this way we can also measure the CPU time and the database time of each. Each gets about 300 answers a night, so its p95 rests on 15 and needs the median of seven nights that the charts show.
- **A p95 needs at least 200 answers a night.** In the mix, a task with a share of 2% gets about 120 in 60 s at 100 requests per second, and 240 at 200. So at 100, only its median is shown. Longer steps would lengthen the night for a figure that the next load gives anyway.
- **The figure for the whole traffic at 10 requests per second** isn't measured. It is worked out from the spreads of the nine tasks, each counted by its share in the mix.
- **Why random arrival:** requests arrive at random times and don't wait for slow answers, as with real users. A load generator that waits would hide a stopped server. In the trial, it showed 5.5 ms where the truth was 64 ms.
- **Why 32 requests under way:** that is about three for each of the 10 connections, so the app always has work. The trial used 32, too.
- **What set the limit** is the app if its core was at least 95% busy; else the database if its two cores were at least 90% busy; else the 10 connections, if they were all in use. Otherwise, the result says that we don't know. The order matters: with 32 requests under way, some nearly always wait for a connection, also when the database is what is slow. If it wasn't the app, the figure of `pg` is marked "at least". The limits of 95 and 90% are our guess, until the first runs.

**The load generator** is the trial's small Go program, cleaned up. `oha`, which we use today, can't report times by kind of request. k6 can, but we expect it to take too much of the shared processor cores. If that is wrong, we take k6, which people know.

## Another distance to the database, another machine

- **Distance:** with a round trip of 5 ms instead of 1 ms, add 4 ms for each sequential query, including the first. *Sequential* are the queries in the longest chain in which each waits for the one before.
- **Another processor** changes all times: in our trial, by a factor of up to 2.8. The comparison between the tools changed less: Prisma 8.0.1 had 40 to 55% of the maximum throughput of Prisma 7 on six processor models.

## One server at a time

Except in the test of memory, only one server exists at any moment, and it works from its start to its end. In the trial, servers took turns and waited for each other, because GitHub's computers changed their speed during a run. Waiting has a price: since version 24.23, Node throws away optimised code when a process is quiet, to save memory (its *memory reducer*), and a server that waits for its turn would pay for that. A server that never waits is quiet only when its traffic is little, as with a user. So Node's defaults stay as they are.

**What this gives up:** if a neighbour is busy for an hour, one client suffers and the others don't. That evens out over many nights. The random order is needed for it, because a neighbour that is busy at the same hour every night would otherwise always hit the same client. The charts show the median of the last seven nights for each client, and compare these medians, not single nights.

## Memory

Every night, for all four clients on both runtimes at the same time, because speed doesn't matter here. They share one database. Only the exports run one after the other.

| Result | How |
|---|---|
| With little traffic | memory of the process (resident set) after ten minutes at 10 requests per second |
| At the busiest moment | the highest value in the app's test while the mix runs at the maximum. Later steps don't count, because a process rarely gives memory back |
| Whether it keeps growing | an hour at 100 requests per second. We compare the memory of the process at the end of the second and of the last quarter of the hour. On Node, also what is still in use right after full garbage collections |
| Large results | the highest value while exporting 100,000 rows: all at once, in a loop, with `cursor`, and page by page. Each way gets a new server, because a process rarely gives memory back |

An hour doesn't prove what happens after days, and the results say so. The container has 2 GB. A client that needs more is reported as "ran out of memory", and not repeated with more.

## Single calls

One process per client and runtime makes the calls through the same functions as the app, on PostgreSQL over a socket.

- **Twelve kinds of calls:** reading 1, 50 and 5,000 rows, and 50 customers with their latest 3 orders; create, update, upsert and delete of one row, and creating 100; and three that are new in Prisma 8, which are a sum inside `include`, `distinctOn`, and taking the next free row.
- **Calls overlap:** a loop inside the process always keeps ten calls under way, as with ten connections.
- **Course:** two minutes of warm-up with all kinds, then each kind alone for ten seconds, in random order. We measure how long each call takes, and the processor time of the whole process, garbage collection included, divided by the number of calls.
- **Time:** about 35 minutes for four clients on both runtimes (calculated). The faster ways don't run here.

**The present nightly check and `pnpm compare` stay as they are,** with the same requests and output. They tell the Prisma team whether a build got slower, and find smaller changes than our charts show. So this test needs neither exactness of that kind nor an alarm.

## Cases and new servers

- **Cases** are those in section 2 of the spec. Each belongs to a task, and runs both ways, on small and on large data, in a random order, at 10 requests per second, or at a lower rate for all tools if one can't carry that. We take the median of 50 answers. Each client runs its cases at the end of the app's test, on the same server, because that is warm. The code of most cases isn't warm yet, as they aren't in the mix. So each way first runs for 5 seconds with as many requests as possible, which don't count. The long-running transaction comes last.
- **Four tasks exist only here:** checking out with a payment, adding 100 new products, loading a supplier's price list, and importing a customer. For the last three, what a tool's users would write first gets 250 answers instead of 50, so that they have a p95 like every other task. They have no figures under load, because nobody does them many times a second.

| Task | Case | Small and large | Note |
|---|---|---|---|
| Customers with their latest orders | N+1 loop | 10 and 50 customers | |
| | no limit | 50 customers with 5 and with 1,000 orders each | this is also the usual cure for the loop. So one sees from how many records on the cure gets slow itself |
| | latest 3 orders in one call | 50 customers with 5 and with 1,000 orders each | |
| Category | no limit | 100 and 2,000 products | |
| List all orders | later page | page 2 and page 1,000, of 20 orders, each with its customer | |
| | 50 concurrent lookups | the customers of 10 and of 50 orders | |
| Find an order | missing index | 5,000 and 500,000 rows | on the tracking number. A foreign key wouldn't do, because Prisma 8 creates an index for it by itself, and Prisma 7 doesn't |
| Check out with a payment | long-running transaction | 10 and 50 checkouts per second | see below |
| Add new products | create in a loop | 10 and 100 | most loops in real code write |
| Load a price list | bulk upsert | 10 and 100 | about half of the products exist already. Both versions of Prisma also send the one SQL statement of `pg`, through their call for raw SQL |
| Import a customer | nested create | 2 and 20 orders | |

- **The long-running transaction:** the checkout calls a payment service that answers after 300 ms. The service is a timer in the app. In the slow way, one transaction creates the order, reduces the stock and waits for the service. In the better way, a short transaction creates the order as unpaid and reduces the stock. Then the app calls the service, and a second short transaction marks the order as paid, or cancels it and gives the stock back. So nobody pays for something that is sold out, and no connection is held meanwhile. Calling the service before any transaction would be simpler, but a customer could pay and get nothing. At 50 checkouts per second, the slow way would need 15 connections, and there are 10. Meanwhile, 10 product pages per second are sent, and their response time is the result, with the number of requests that fail. Here, a failed request is a result, and doesn't make the test invalid. Each of the four runs takes 30 seconds.
- **The cases with many queries** (loops, lookups by id, upserts, nested create) also run with 5 ms distance, both ways, on the large data only.
- **We record** the response times, the CPU time of the process, and the time in the database that PostgreSQL reports, because each way runs alone. The time of a case isn't divided any further.
- **New servers:** 20 starts of each client, with the app bundled into one file, from starting Node to the first answer that needed the database. How long a server takes to reach its normal speed follows from the warm-up in the app's test. Lambda and Vercel add a start-up time of their own, which we don't measure.
- **Time:** about 55 minutes on one runtime (calculated).

## Queries, and where the time goes

A separate pass without timing records what PostgreSQL received for each task, each case and each single call, on each size of the data. Only one runs at a time. We keep the SQL, the number of statements, how many stand in the longest chain in which each waits for the one before, and how many rows the database looked at and returned. Every statement counts, also `BEGIN`, `COMMIT`, savepoints and the login check. That check reads the session by its token, in one query with every tool.

At 10 requests per second, we divide each request's time into three measured parts: the distance (the longest chain of statements that wait for each other, times the round trip), the database (the time that PostgreSQL reports for them), and the app's process (its CPU time). This comes from the step in which each request runs alone. **What Prisma adds** is the difference from `pg` in all three, so statements that it sends in addition count as Prisma's. We store all three parts and the response time. What the parts don't explain is shown as the rest.

## Pauses

For each client and load, we record every stretch in which answers came over 30 ms later than is typical for that request: its start, its length, and how many answers it delayed. Results give the number of stretches per minute and their median length. The longest isn't shown, because it can come from the machine.

In the three long trial runs at 400 requests per second, 300 s per client, Prisma 8 had 36 to 41, with medians of 103, 128 and 143 ms; Prisma 7 had 42 to 53, with medians of 38, 39 and 47 ms; `pg` none. These are stretches with answers over 30 ms. They include the time in which the queue empties. Garbage collection probably explains most of them. At 100 per second there were hardly any.

## Answers

Every client's answers, and the rows that it stored, are compared with those of `pg`, before and after each test, because a client that answers wrongly may look fast.

Every client does the same work: in all tests but that of memory, each has its own copy of the database, each checkout takes a cart that hasn't been used, stock never runs out, and an empty cart counts as a failed request.

**Carts have 1 to 5 products, 3 on average,** because a tool may keep something for each new size of a write, and with 3 items every time, such a memory leak would stay unseen. The number follows from the cart's own number. So the same checkout has the same items with every client and in every run, and the answers can be compared. Queries are counted for carts with 1, 3 and 5 products, and each number is stored. The calculation of the shares uses the average.

## When a test has no result

- **A client answers wrongly:** it gets no result for that call or request, nor for the mix.
- **Requests of a client fail, or its server ends:** that is its result, and no missing night. Up to 1% of failed requests, the figures count, and the share that failed stands beside them. Above that, the client has no response time or throughput for this step that night, but the result says that it failed, how many requests did, and on how many of the last seven nights. The other clients keep their results.
- **The test itself fails,** because every client failed or `pg` answered wrongly: there is no result that night. The median leaves the night out, and after seven such nights the line has a gap.

Nothing is repeated, and everything else is published, also when it is surprising.

## When results are missing

A small daily workflow on GitHub looks at the date of the newest results, and opens an issue in `prisma/benchmarks` if they are over two days old. It runs there because the machine itself may have failed. The issue is assigned to the login in the variable `NIGHTLY_ASSIGNEE`, as today.

## Where the tests run

**On an ordinary virtual machine on one of Prisma's shared servers,** without cores of its own. So neighbours make the lines move more. Comparisons between the tools can be relied on, milliseconds are approximate. Its processor is an AMD EPYC 9254.

| It needs | For what |
|---|---|
| 4 virtual CPU cores | one for the app, two for PostgreSQL, one for the load generator, the runner and the system |
| 12 GB of memory (calculated) | the web server up to 2 GB; PostgreSQL's files 3 to 4 GB, as only the original of the database and one copy exist at a time; its buffers 1 GB; all else about 2 GB. That is about 9 GB. The test of memory runs eight servers at once, but on one database, and needs about as much |
| 50 GB of disk | builds of Prisma, containers, results |
| Root | adding the distance to the database with `tc netem`, as in the trial |
| Outgoing internet | installing builds and publishing results |

**The first two weeks show whether this is enough.** The ratio of the last release of Prisma 8 to Prisma 7, neither of which changes, should then differ by less than 10% between the median of the first seven nights and that of the next seven. If it differs by more, we look for a quieter time or another machine.

**Rejected:** GitHub's free computers, because several of them for a few hours every night would be an unfair load on a free service. They also differ from night to night, by up to 2.8 times in speed. Compute itself, because it runs apps on Bun only, and we need Node, too. The shop may run there later, as a separate result that resembles production.

**The night** runs one test after the other, because two at once would disturb each other:

| Test, on Node and on Bun together | Time (calculated) |
|---|---:|
| The app: four clients, and three faster ways | 4 h 20 min |
| Single calls | 35 min |
| Cases and new servers | 1 h 50 min |
| Memory, all at once, and the exports | 1 h 30 min |
| Installing, seeding, checking | 25 min |
| **All** | **about 8 h 40 min** |

It starts at 21:00 UTC and is done by about 05:40.

**Nothing else runs in the virtual machine beside the tests,** and updates of the system are made by hand, one at a time. The chart marks each. Each result names the processor, kernel, runtime, PostgreSQL and settings.

**Security.** The machine runs the newest builds and many packages by others:

- **No code from outsiders.** It isn't a GitHub runner, because `prisma/benchmarks` is public, and a pull request could then run code on it. The machine fetches `main` itself, once a night. CI for pull requests stays on GitHub.
- **No secrets where packages run.** Installing and measuring happen in containers without keys, and measuring without internet. A separate user, who runs none of the packages, checks the results and publishes them, with a key that can write only to `prisma/benchmarks`. `main` has to be protected there.
- **No way to Prisma's internal systems.** Only maintainers of this benchmark can log in.

**If the machine fails,** there is no second one, and results stop until it is replaced. A script in the repository sets up a new machine. The chart marks the change. Published results stay.

## Bun

It needs a pinned version of Bun, a way to start each app with it, and memory and processor time read from the operating system, because Node's own settings and records don't exist there. `pg`, Prisma 7 and Prisma 8 give correct answers on it for the first three tasks that we built. Every test runs on Bun as on Node, because Prisma's own platform runs apps on Bun.

## Later

| What | Why not from the start |
|---|---|
| Prisma with middleware, with hooks, or with a tracing tool that wraps `pg` | Each is a client of its own, and lengthens every test. They are the first addition, because a wrapped `pg` takes another path through Prisma that nothing measures |
| Where the time goes inside Prisma | A profile can show it on demand. It isn't exact enough to be judged every night |
| Node.js 22, Supabase roles | Each would repeat every test. The people who improve Prisma 8 need them least |
| MongoDB, MySQL, MariaDB, SQLite | At Early Access. Each needs its own raw driver, its own app and more hours of the night. The results name their database, so that they can be added |
| Other tools | Left out by the brief for now |

## Files

The results are public files with a fixed address, one set for each night. **What a record holds is described in one place, [results.md](results.md),** and the tests deliver exactly that. The records are kept for good, because a night can't be measured again. How they are stored and queried for the page is designed together with the page. The branch `nightly` stays as it is, because the present check reads its files there and fails on others.

By calculation, a night has about 1,500 records and a few megabytes.

**Kept for a week on the machine:** the logs of the servers and of PostgreSQL, to look into a test that failed.

`pnpm measure` runs the app's test on Node with `pg`, Prisma 7 and the last release of Prisma 8, in about an hour (calculated). The cases aren't part of that hour. Options add them, Bun and the other tests. It needs Linux, four CPU cores, and Docker or Podman, and may ask for administrator rights to add the distance to the database.

**Somebody else's run agrees with ours** if each tool sends the same number of queries, and the maximum throughput of Prisma 8, as a percentage of that of Prisma 7, is within 30% of ours. For example, if ours is 48%, then 34 to 62% agrees. The limit is this wide because their processor is probably another one: in the trial, the percentage lay between 40 and 55%.
