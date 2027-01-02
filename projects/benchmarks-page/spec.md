# Spec: benchmarks that show how an app performs on Prisma 8

*31 December 2026. Derived from the [brief](brief.md). [architecture.md](architecture.md) explains how we measure. In [first trials](../../trials/prisma-8-first-results/README.md), Prisma 8.0.1 reached 40 to 55% of the maximum throughput of Prisma 7.*

We are building an online shop for testing. Every night, we put it under load on Prisma 8, on Prisma 7 and on the plain `pg` driver, on Node and on Bun, and measure its response time, throughput, CPU time and memory.

The results feed the page that replaces [benchmarks.prisma.io](https://benchmarks.prisma.io).

| Test | What we measure | What a developer learns |
|---|---|---|
| The shop under load | response time, maximum throughput, CPU time, memory, cold start | what to expect from an app with similar tasks |
| Thirteen patterns that make an app slow, such as N+1 queries | response time, number of queries and their time, rows that the database scans, records, rows and bytes that it sends | what each costs, how to recognise it, what to write instead, and whether the app or Prisma causes it |
| Single calls without a web server | CPU time, duration, number of queries, records, rows and bytes | how much of a request's time a call takes |

## 1. An online shop under load

The shop's traffic consists of eight tasks. From "Add to cart" on, each also checks who is logged in.

| Task | Why a shop needs it | What it does | Share of traffic |
|---|---|---|---:|
| Open a product page | shoppers decide here | reads a product with its stored rating, its pictures and the latest 5 reviews | 50% |
| List the products of a category | shoppers browse | reads 20 products that are in the category, each with its main picture, and their total number. A product can be in several categories | 30% |
| Add to cart | shoppers choose what to buy | reads the product, updates the cart, reads the cart | 6% |
| List my orders | customers check what they bought | reads the latest 10 orders with their items and products, and their total number | 6% |
| Check out | shoppers buy | in one transaction: creates an order with 1 to 5 items, reduces the stock, empties the cart | 2% |
| List customers with their latest orders | staff answer a customer | reads 50 customers, each with the latest 3 orders | 2% |
| List customers with what they spent | staff see who buys | reads 50 customers, each with the number and the sum of their orders | 2% |
| Take the next order to pack | two packers mustn't take the same order | locks the oldest open order that nobody else has locked | 2% |

**We choose tasks by what a shop's customers and staff need.** Our sources are [shops and other apps on many tools](../../trials/application-queries/README.md). The shares are our choice, and for staff a guess. Shoppers mostly look: in three shops with published figures, 2.5 to 5.4% of what they do is adding to the cart, and 0.8 to 1.5% is buying. That one in ten products added is already in the cart is our assumption, too. It matters for Prisma 8, which then sends one statement more, because its `upsert()` can't add to a value. The product page has the largest share, because many people come straight to it, by a link or a search engine. Search in the shop is left for later, as a subject of its own, because it brings full-text search with it.

**The shop is written as one would write it on Prisma 8 today.** Only Prisma 8 has one call for what customers spent, and one that locks the next order to pack. Neither version has one for a page of a list with its total number.

**Two more everyday tasks of the staff are measured only alone:** list all orders, and find an order by its tracking number.

**We send each task alone,** at 10 requests per second, which many apps probably never exceed, and at its maximum. **We send the traffic as a whole** at 100, 200 and 400 requests per second, because the tools began to differ in this range in our trial, at 80% of each tool's own maximum, and at the maximum. The response times of each task within it are its results under load. For the two tasks that aren't in the traffic, those are the response times at their maximum. A tool isn't measured above 80% of its maximum, and the result says so. If that happens on some nights only, they count as worse than every measured one ([the rule](results.md#when-a-tool-couldnt-carry-the-load)).

**For each everyday task, and for the traffic as a whole, we measure:**

- **Response time:** the median and the 95th percentile (p95, the time that 95% of the answers stay under). At 100 requests per second, tasks with a share of 2% show only the median. For the traffic as a whole at 10, it is worked out from the tasks. At 80% of a tool's maximum, we show only the median.
- **Maximum throughput:** the requests per second that one server answers at saturation, without those that failed. Each result names what limited it: the app's CPU core, the database, the number of connections, or that we don't know.
- **Failed requests,** as a result of the tool. If over 1% fail at a load, the result shows that and no response time, because the answers that did arrive would flatter the tool. We say that a tool fails at a load only if this happened, or its server ended, on at least four of the last seven nights, because a short disturbance of our machine can be enough for a single night. On fewer nights, the result says on how many, and each of them counts as worse than every measured one. Otherwise, a tool would be judged by its good nights alone.
- **Whether the server held 80% of its maximum:** on how many of the last seven nights it did. It didn't if over 1% of the requests failed, if the server ended, or if answers were delayed for over 2 seconds without a break. So near its maximum, a server has little reserve for a disturbance of our machine. Delays alone never mean that the tool fails: the result then says, for example, "held on 3 of 7 nights".
- **CPU time and number of queries,** because they say where Prisma's time goes. We count every statement that reaches the database, `BEGIN`, `COMMIT` and the login check included.

**For the app as a whole, we measure:**

- **Pauses,** which the median and the p95 hide: periods in which answers take over 30 ms longer than the median of the same request, as during garbage collection.
- **Memory** of the server process, because an app must not run out of it: with little traffic, at maximum throughput, and during an export of 100,000 rows. An hour of steady load shows a fast memory leak. Above 2 GB, a tool is reported as out of memory.
- **Cold start,** from starting the server to its first answer, and the warm-up time until it reaches its normal speed. The time that a serverless host adds isn't included.

**The conditions** are those of users, by default or usually:

| Condition | Choice | Why |
|---|---|---|
| Runtime | Node 24 and Bun, side by side in every result | Prisma 8 is designed for Node first, and Prisma's platform runs apps on Bun |
| Web server | one CPU core and 2 GB of memory | the default of Vercel |
| Database connections | 10 | the default of all three tools |
| Network round trip to the database | 1 ms, added artificially. For the maximum throughput of the whole traffic, and for patterns with many queries, also 5 ms | as within a data centre, and as between two |
| Data | a shop that has been running for three years: 10,000 customers with 50 orders each on average, 500,000 in all, and 5,000 products, in 58 tables. For each task at 10 requests per second, also the same shop when it was young: 5,000 customers with 10 orders each, and 1,000 products | a shop with hundreds of requests per second has customers with long histories. 58 is the median of [the 19 apps](../../trials/app-query-patterns/README.md#1-which-queries-are-common) |
| Indexes | those on foreign keys, which Prisma 8 creates by itself in a new app, and one for each filter that would otherwise scan a whole table | what a new app has whose developer follows the documentation. An index made for the order of one query is measured as an improvement. An app that comes from Prisma 7 keeps its old indexes, and may have none on a foreign key, which is measured as a pattern |

**"More data" means more records and longer histories.** An app that runs for some years has more customers, and each of them has more orders. Longer histories slow down the tasks that read them: in [a try](architecture.md#the-two-sizes-of-the-data), Prisma 7 took 7.5 ms for the customers with their latest orders when each had 10, and 14 ms when each had 50. Prisma 8 took 6 and 10.

**What carries over to an app of your own.** A real app does more in each request than ours, which has no web framework, validation or rendering. That takes the same time with each tool, so the tools lie closer together than here. For example, if a request takes 2 ms of CPU time with one tool and 4 with another, the second reaches half the throughput. With 2 ms of your own code in both, it reaches two thirds (invented figures).

| Figure | In a similar app under similar conditions | On another machine |
|---|---|---|
| Number of queries | usually the same | the same |
| CPU time that Prisma adds to a request | roughly the same | other, by a factor of up to 2.8 in our trial |
| Response time | with little traffic, roughly, plus the time of your own code. Under load, more, because requests wait for the same CPU core | other |
| Maximum throughput | lower. Ours is an upper bound | other |
| Difference between the tools in percent | smaller | roughly the same |
| Memory, pauses, cold start | at least as much, because more code needs more | memory roughly, times other |

That a similar app performs similarly is our assumption. If your database is further away, each sequential query takes longer by the difference: with a round trip of 5 ms instead of 1, a task with three of them takes 12 ms longer. A commit in PostgreSQL waits until its write-ahead log (WAL) is on disk. Our database is in memory, so we make each such write take 1 ms. In published tests, one small write took about as long on Amazon's standard network disk (gp3, in one zone). [The architecture](architecture.md#what-a-disk-and-encryption-change) says how certain that is. With little traffic, each checkout, product added to a cart and order taken for packing waits for it once. So if a write takes 2.5 ms on your disk, add 1.5 ms. **We chose this delay, and it makes Prisma look better beside `pg` at the maximum of one of these three tasks alone** than files in memory without it: in the checkout on Node, `pg` lost 26% on a fast disk, where a write took 0.15 ms. With 1 ms, we expect it to lose more. It would then answer fewer than 5 times as many requests as Prisma 7, and not about 6 times. Prisma 7 can lose noticeably, too, but less ([more](architecture.md#what-the-delay-changes)). On a faster disk, the lead of `pg` is larger than we show. Our connection isn't encrypted: in our one test, encryption lowered the maximum of the whole traffic by 1 to 8%.

## 2. Thirteen patterns that make an app slow

We measure each pattern beside the better way, most of them on small and on large data. We chose the patterns by [the code of real apps](../../trials/app-query-patterns/README.md#4-common-mistakes) and by [what users report](../../trials/prisma-pitfalls/README.md). The last five tasks are here only for their patterns. Adding products, loading a price list, importing a customer and sales by day are done now and then. So they have a median and p95, but no results under load.

| Task | Pattern, and what happens in Prisma 7.10.1 and 8.0.1 | How to recognise it | Cause | Better way |
|---|---|---|---|---|
| List customers with their latest orders | **N+1 queries in a loop:** one for the orders of each of 50 customers, 51 in both versions | the query log repeats a statement for each record | the app. With long histories, Prisma 7's one call is no cure, because it needs more CPU time than the loop. That is Prisma's fault | one call that includes the orders, with a limit. In Prisma 7, this can cost the server more CPU time than the loop, from somewhere between 130 and 250 orders for each customer on, depending on the run ([more](#customers-with-many-orders-in-prisma-7)) |
| | **No limit:** all orders of each customer are read, or all products of a category | the answer has far more records than the page shows, and grows with the data. The log shows a statement without `LIMIT`. For related records in Prisma 7, that proves nothing, because a call with a limit sends none for them either | the app. Beside that, Prisma 8 takes almost twice as long as Prisma 7 for many records, mostly for its own work ([figures](architecture.md#many-records-in-one-answer)) | a limit. For customers with 1,000 orders each, Prisma 7 still loads all 50,000, as the next row says. There, the limit saves only the work on the answer |
| | **The latest 3 orders in one call,** of customers who have 1,000 each: the database sends all 50,000 orders to Prisma 7, and only 150 to Prisma 8, as JSON within the rows of the 50 customers | the statement for the orders has no limit, although the call has | Prisma 7 is inefficient | in Prisma 7, the orders in raw SQL, or the preview feature `relationJoins`, which changes other calls, too. Both need an index on customer and order id to be fast ([more](#customers-with-many-orders-in-prisma-7)) |
| List all orders | **Offset pagination:** for a later page, the database reads all rows before that page, too. Prisma 8 also looks up the related records of all these rows, here the customer of each order: for page 1,000, the database looks at 40,001 rows, and at 20,021 with Prisma 7 and `pg` | a large `OFFSET`; later pages take longer. In Prisma 8, `EXPLAIN` shows a part that ran once for each skipped row (`loops`) | with related records, Prisma 8 is inefficient, which is nearly all of the cost on a far page. For the offset itself, the app | cursor pagination: the page after the last row seen. If the app needs page numbers, in Prisma 8 [first only the ids of the page](#a-later-page-by-its-number-in-prisma-8) |
| | **50 concurrent lookups,** of the customer of each order: 50 queries in Prisma 8. Prisma 7 batches them into one | the log shows the same statement many times at one moment | Prisma 8 lacks batching, which Prisma 7 has | one call that includes the customers |
| Find an order by its tracking number | **Missing index:** the database reads one order after the other until it finds the right one, and the whole table if there is none | `EXPLAIN` shows a sequential scan of a large table | the database schema | an index |
| List customers with their latest orders | **Missing index on a foreign key.** An app that comes from Prisma 7 may lack it: Prisma 8 adds none for an old schema and doesn't point it out, as a real upgrade to 8.0.1 has shown. That also slows lists that load all related records, nested lists, counts, and ordering by a count. For customers with 50 orders each, Prisma 8 took 517 ms and Prisma 7 31, in a try on a shared machine | a list with related records is slow with every length of history. `EXPLAIN` shows many "Rows Removed by Filter" for the foreign key, also below an index scan on the primary key | the database schema, and Prisma 8's query: it searches the orders once for each customer. A statement that reads those of all 50 at once took 28 ms with `pg` | an index on the customer |
| List customers with their latest orders | **An index without the column that sorts:** it finds a customer's orders, but the database has to read and sort them all for the latest 3. With 1,000 orders each, Prisma 8 took 50 ms in a try on a shared machine, and 6 with the better index | `EXPLAIN` shows a sort below the limit; answers slow down as histories grow | the database schema. Prisma 8 creates only the index on the customer | an index on customer and order id |
| Check out with a payment | **Long-running transaction** that waits for the payment service: it holds one of the 10 connections meanwhile. When all are taken, every other request waits | requests wait for a connection or fail, while the database has little to do | the app | reserve the stock and create the order in a short transaction, call the service, and confirm or cancel the order in a second one |
| Add 100 new products | **N+1 queries that write:** a create for each, 100 in both | the log repeats an `INSERT` | the app | one bulk create. It also commits once instead of 100 times, and each commit takes at least 1 ms here |
| Load a supplier's price list | **Bulk upsert,** creating or updating 100 products in a transaction: 102 queries in both | the log repeats an `INSERT ... ON CONFLICT` | Prisma 7 and 8 lack a call for it | no call in Prisma yet. One SQL statement, sent through Prisma. It fails if the same product stands in the list twice, and skips what Prisma fills in by itself, such as `@updatedAt` |
| Import a customer with 20 orders of one item each | **Nested create,** in one call: a query for each order and item, 44 in Prisma 7, 43 in Prisma 8, 5 with `pg` | one `INSERT` for each order and item | Prisma 7 and 8 are inefficient | one create and two bulk creates |
| Sales by day: the number and sum of the orders of each of the last 30 days, as for a chart | **Adding up in the app:** all 14,400 orders of these days are read, for 30 rows | a statement that returns thousands of rows for a small answer | the app. Beside that, Prisma 8 needs about 100 ms of CPU time for it, Prisma 7 27 to 37, and `pg` 19, in short runs ([figures](architecture.md#many-records-in-one-answer)). Prisma 7 also lacks a call that groups by day, which Prisma 8 has in its SQL query builder | group in the database: Prisma 8's SQL query builder with a raw expression for the day, raw SQL in Prisma 7 |

**To see whether a tool loads too much, we compare the records that it loads with those in the server's answer.** In the grown shop, the answer for 50 customers with their latest 3 orders has 135 orders, because 5 of them have none. Prisma 7 loads all 2,500 orders of these customers for it. `pg`, Prisma 8 and Prisma 7 with `relationJoins` load the 135. But more records than in the answer aren't always a mistake: in a checkout, both versions of Prisma read the cart to work out the order.

**The number of rows can't show this.** `pg`, Prisma 8 and Prisma 7 with `relationJoins` can get related records as JSON within the row of their parent. Plain Prisma 7 gets each as a row of its own. So a product page comes as 8 rows in Prisma 7 and as one in the others, with the same 8 records: the product, 2 pictures and 5 reviews.

**The bytes show whether a tool loads columns that nobody uses,** because a record counts the same with one column or with all. For the same records, a difference of up to about a quarter, compared with `pg`, says nothing. A larger one is a reason to look at the columns in the SQL ([more](architecture.md#queries-and-where-the-time-goes)).

**In your own app,** the query log shows neither records nor bytes. Look there for a statement without a limit, or one that returns columns that your code never reads.

**Who causes it?** Developers may expect an ORM to choose an efficient query for their call. So we compare the SQL that Prisma sends with SQL that an experienced developer would write to return exactly what the call asks for. For the nested create, that is 5 queries instead of 43, so the cause is Prisma.

1. **If the developer's SQL does clearly less work,** the cause is Prisma. For a single call, it does something inefficient. Concurrent calls are judged together, because Prisma could batch them. If it sends one query for each, it lacks a feature. Sequential calls, as in a loop, are judged one by one, because Prisma can't know what comes next.
2. **If it doesn't, but Prisma has a better call, or an index is missing,** the cause is the app or its schema. If that call is itself inefficient by rule 1, so that it can cost more than the slow way, we name Prisma, too. That is so for the loop in Prisma 7, if the customers have long histories.
3. **If it doesn't, and Prisma has no better call,** Prisma lacks a feature.

**This rule judges only the SQL,** and not the work of the app, such as turning rows into objects. Where a tool needs much more CPU time for that than another, the result says so beside the cause, because the SQL alone would put all the blame on the app.

**Raw SQL counts as a part of Prisma's call if it is only a function or an expression in it,** such as the day in the sales by day. An expression counts only if it works on the record's own fields and on values that are the same for all records. If it has to carry another value for each record, or if the developer has to write a query of their own in SQL, also as a part of a call, Prisma lacks a feature, as with the bulk upsert.

Two causes can come together, as with the missing index on a foreign key: with it, even an inefficient query is fast. In the same way, Prisma 8's lookups for the rows that an offset skips don't matter with a cursor.

The rule doesn't fit the long-running transaction, because its SQL is fine. What happens while it holds a connection is the app's choice. So we measure how long other requests wait, and how many fail. By default, Prisma 7 ends a transaction after 5 seconds, and Prisma 8 doesn't.

**With more payments than the connections can carry, everything else waits, too.** If each payment holds a connection for 300 ms, 10 connections allow at most 33 payments per second. In a trial on a shared machine, on Node, we sent 50 per second for 30 seconds. Beside them, the product page took about 3 seconds in the median with every tool, and 28 to 41% of the checkouts failed. With the better way, it took 2 to 3 ms, and nothing failed.

- **The 3 seconds depend on the 30 seconds of load.** The queue grows while the load lasts, until requests fail because they have waited too long. After 3 seconds of load, the product page took 0.2 to 0.9 seconds. So what carries over to another app is the limit, which is the number of connections divided by the time that each is held.
- **At 10 payments per second, the slow way costs the others nothing that can be seen:** the product page took 2 to 4 ms in both ways, in short runs. So the mistake doesn't show before the traffic grows.
- **The tools can't be compared by the response time of the checkouts,** because it leaves out those that failed. They also fail at different moments: Prisma 7 refuses them after a short wait for a connection. With `pg` and Prisma 8, they wait until the load generator gives up after 10 seconds.
- **What the better way needs in a real app:** if the card is refused, the customer gets the cart back. If an order stays unpaid because the app stopped or the payment service didn't answer, ask the service first, because the payment may have gone through.

### Customers with many orders, in Prisma 7

**In Prisma 7, one call with a limit isn't always better than the loop.** It loads all orders of each customer and throws away all but three. So it gets slower as the histories grow, and the loop hardly does:

| 50 customers with their latest 3 orders | 50 orders each | 200 | 400 | 1,000 |
|---|---:|---:|---:|---:|
| Loop: response time | 68 ms | 69 ms | 69 ms | 69 ms |
| Loop: CPU time of the app | 8 ms | 9 ms | 8 ms | 9 ms |
| One call: response time | 9 ms | 19 ms | 41 ms | 120 ms |
| One call: CPU time of the app | 4 ms | 12 ms | 33 ms | 93 ms |

- **For a single answer, the call is faster up to about 600 orders for each customer.** That is at a round trip of 1 ms, and with an index on customer and order id, as in the table. At 5 ms, the loop takes about 280 ms, and the call is still faster with 1,000 orders.
- **For a busy server whose CPU core is the limit, the loop is cheaper from somewhere between 130 and 250 orders on,** depending on the run, because the call then needs more CPU time. We conclude that from the CPU time, and haven't measured the maximum throughput. At 5 ms, the CPU time is nearly the same.
- **With only the index on the customer,** the loop still needs much less CPU time: with 1,000 orders each, it took 16 ms, and the call 95, in a trial. But the single answer of the loop took 128 ms there, and that of the call 112. That is so for customers who haven't ordered for a month, like these ([why](architecture.md#the-loop-and-the-one-call-with-long-histories)).
- **In Prisma 8, the call is always better:** 5 ms with every length of history, if there is an index on customer and order id.

**What to write instead in Prisma 7: only the orders in raw SQL.** With an index on customer and order id, this took 5 ms and 1 ms of CPU time with every length of history, and 17 to 19 ms at a round trip of 5 ms. With only the index on the customer, it took 39 ms and 7 ms of CPU time with 1,000 orders each, at a round trip of 1 ms. That is still much less than the 112 and 95 of the one call. It changes no other call. **It also helps with short histories:** with our shop's 50 orders for each customer and only the index on the customer, the list took 7.3 ms instead of 10.2 in a try on Node, and the server answered almost four times as many at its maximum:

```ts
// Prisma 7. Needs @@index([customerId, id]) on Order.
const customers = await prisma.customer.findMany({ where: { id: { gt: after } }, orderBy: { id: 'asc' }, take: 50 });
const orders = await prisma.$queryRaw<Order[]>`
  select o.* from unnest(${customers.map(({ id }) => id)}::int[]) as c(id) -- the type of your ids
  cross join lateral (select * from "Order" where "customerId" = c.id order by id desc limit 3) o
  order by o.id desc`;
const list = customers.map((customer) => ({ ...customer, orders: orders.filter(({ customerId }) => customerId === customer.id) }));
```

**Or switch on the preview feature `relationJoins`,** and keep the one call. With the same index, it took 4 ms and 1 ms of CPU time. But it changes every call that loads related records. In a try, a far page by offset got about ten times slower with it, 22 ms instead of 2.3, for [the same reason as in Prisma 8](#a-later-page-by-its-number-in-prisma-8). For such a list, set `relationLoadStrategy: 'query'` in the call, which brings back the usual way. The nights don't measure later pages with `relationJoins`.

- **What raw SQL costs:** TypeScript doesn't check the names in it, and it needs a change when the table gets another name.
- **Without the index on customer and order id,** both are still much cheaper for the app, but the database reads and sorts all orders of each customer. With 50 orders each, `relationJoins` took 12.4 ms in the first whole night, and the usual call 11.4. With 1,000 orders each, `relationJoins` then needed 122 to 135 ms in the database alone, so it is no faster than the usual call.
- **The loop with all its queries at once,** with `Promise.all`, took 11 ms, but 4 ms of CPU time, and one such answer takes all 10 connections.
- **What the figures are:** they are from tries and short runs, and not from a night. The nights will measure the one call, the loop and the orders in raw SQL for 1,000 orders each, all with [the index on customer and order id](architecture.md#cases-and-new-servers). In a short run with five answers each, they took 113, 70 and 7 ms, which agrees with the try. The figures with only the index on the customer are from a trial with 20 answers each, also on a shared machine, and for the loop and the raw SQL, the nights won't measure that index. Those of `relationJoins` are from three short runs. The others are medians of two turns with 25 requests each, and of one turn for raw SQL and `Promise.all`, one at a time, with the web server, on Node, at a round trip of 1 ms and with the index on customer and order id, on a shared machine ([in full](architecture.md#the-loop-and-the-one-call-with-long-histories)).

### A later page by its number, in Prisma 8

**If you load related records with an offset, Prisma 8 looks them up for the skipped rows, too.** In a list of orders with their customers, page 1,000 took 39 ms, and 2.3 ms with Prisma 7. A cursor avoids this, and took under 1 ms. But it can't jump to a page by its number. If your app needs that, ask first for the ids of the page, and then for these records with everything that belongs to them:

```ts
// Prisma 8, instead of one call with offset(), limit() and include().
// Both calls need the same order, and no two records may have the same place in it.
const rows = await Order.orderBy((o) => o.id.desc()).select('id').offset((page - 1) * 20).limit(20).all();
const orders = await Order.where((o) => o.id.in(rows.map(({ id }) => id)))
  .orderBy((o) => o.id.desc())
  .include('customer', (customer) => customer.select('name', 'email'))
  .all();
```

- **What it gains:** page 1,000 took 2.3 ms in this way. The database still reads the ids of all skipped orders, so later pages still take longer, but much less so.
- **From which page on:** at a round trip of 1 ms, it was slower on page 2 and clearly faster on page 100 (4.7 ms for the one call, and 1.4 plus the round trip for this). So it is for lists in which people really go that far.
- **If the list is sorted by something else,** such as the date, add the id as the second column in both calls. Otherwise, two orders of the same moment can change places between the pages, and one is shown twice or never.
- **What it costs:** the second call waits for the first, so it takes one more round trip to the database. If an order is deleted between the two calls, the page has one less.
- **Whom it can meet:** far pages of every list with an offset and an `include`. It costs more, the more belongs to each row: page 50 of one customer's orders, 10 on a page with their items and products, took 6.5 ms, and 1.8 in this way. In our shop, "my orders" shows only the latest 10, so it isn't affected. The category page is, but hardly on its first pages ([more](architecture.md#a-later-page-by-offset-with-related-records)).
- **What the figures are:** medians of 60 calls in each of two tries, one at a time, without an added round trip and without the web server, on a shared machine. They are from these tries, and not from a night. The nights will also measure the ids first ([the cases](architecture.md#cases-and-new-servers)).

## 3. `pg` and Prisma 7 beside every result

`pg` shows how fast the same work can be without Prisma. As it is also the driver that Prisma uses by default, the difference between the two is the time that Prisma adds. Prisma 7 shows what moving to Prisma 8 would change.

**Every tool does the same task:** both versions of Prisma as their documentation teaches ([an example](../../trials/prisma-8-first-results/README.md#one-call-50-customers-with-their-latest-3-orders)), except that Prisma 7 reads a page and its total [without a transaction](architecture.md#clients), and `pg` with the SQL that an experienced developer would write. A tool that returns wrong data for a request gets no result for it, nor for the traffic as a whole. Plain calls come first. Beside them stand `relationJoins` in Prisma 7, and prepared statements in Prisma 8 (only reads) and `pg`, which are built once and then reused. We measure these at 10 requests per second and at maximum throughput.

**Preparing makes one query of Prisma 8 much slower:** the one that finds the next order to pack. In a try in the grown shop, this task took 2.5 to 7 ms with the plain call. Prepared, it took 45 to 80 ms from the sixth time on that a connection ran it. In the first whole night, it took 41 ms instead of 8.5 on Node, and 42 instead of 7.8 on Bun.

- **Whom it can meet:** every app that prepares a query with a constant in its filter, here `status: 'open'`, and has a partial index for just this constant, here one of only the open orders.
- **How to recognise it:** the first five runs on each connection are fast, and the later ones slow. `EXPLAIN` of the query with the constant written into it shows only the fast plan. To see the slow one, prepare the statement in PostgreSQL with `$1` in place of the constant, set `plan_cache_mode = force_generic_plan`, and run `EXPLAIN ANALYZE EXECUTE`.
- **Cause:** Prisma 8 is inefficient. It sends the constant as a parameter, and from the sixth run on, PostgreSQL may use one plan for all values. That plan can't use the index of the open orders. With `pg`, the constant stands in the SQL, and a prepared statement stays fast.
- **What to do:** don't prepare such a query. Prisma's documentation offers preparing for a query that runs [many times with different values](https://www.prisma.io/docs/orm/reference/transactions-and-runtime#prepared-statements-postgresql), and this one has no value that changes. But one of its examples has none either, and it doesn't warn of this. If you want to prepare it all the same, an ordinary index on the constant's column and the one that sorts, here status and id, kept it fast in a try. That index is larger than the partial one, and [costs more with each write](architecture.md#a-prepared-query-that-is-slower).
- **How we measure it:** prepared, as this task alone, beside the plain call. **The whole traffic with prepared statements keeps a query plain if preparing makes its task slower alone,** because a developer decides for each query whether to prepare it. The same holds for `pg`. Slower means that the median response time of the task alone, at 10 requests per second in the grown shop, is longer by more than [the limit for this figure](results.md#when-a-tool-counts-as-faster-or-slower). The result names each query that stays plain. Beside the gain, it shows the cost: how much slower each of these tasks is when prepared, and that whoever prepares every read may gain no throughput. In a short run with every read prepared, they hardly did, if at all. With this one query plain, the whole traffic gained about 40% in the first whole night ([more](architecture.md#a-prepared-query-that-is-slower)).

**If an everyday task is far from `pg`, the result says why:** what causes it, by [the rule for the patterns](#2-thirteen-patterns-that-make-an-app-slow), and what to write instead, if there is a better way.

**A task is far from `pg` if Prisma adds at least 2 ms to its median response time, or at least 1 ms of CPU time to a request at its maximum,** on Node or on Bun. The response time is that of the task alone, at 10 requests per second in the grown shop and a round trip of 1 ms. The difference must also be larger than [the limit for its kind of figure](results.md#when-a-tool-counts-as-faster-or-slower). Both numbers are provisional, and a task is judged by the median of seven nights.

**No user notices 2 ms.** [About 100 ms still feel instant](https://www.nngroup.com/articles/response-times-3-important-limits/), and with little traffic, none of our ten tasks feels slower with Prisma. We look all the same, for two reasons. If the 2 ms are two needless round trips, they become 10 ms with a database 5 ms away. And CPU time is what a busy server runs out of ([more](architecture.md#the-everyday-tasks-compared-with-pg)).

In the first whole night, six of the ten tasks were far in at least one version. The times are what Prisma adds to `pg`, on Node / Bun:

| Task | Prisma 7 | Prisma 8 | Cause | What to write instead |
|---|---:|---:|---|---|
| Add to cart | 2.9 / 2.8 ms | 3.1 / 2.4 ms | the app asks first whether the product exists. Beside that, Prisma 7 reads the cart with two queries, and Prisma 8 needs time for its own work | [no lookup](#a-query-that-waits-although-it-neednt) |
| List my orders | 3.0 / 2.6 ms | not far | Prisma 7 reads the orders, their items and the products one after the other | in Prisma 7, [`relationJoins`](#a-query-that-waits-although-it-neednt), with care |
| Check out | 14.2 / 13.7 ms | 14.6 / 13.9 ms | the steps of the transaction wait for each other | fewer calls, below under "The second cause" |
| List customers with their latest orders | 4.5 / 4.5 ms | 2.4 / 2.2 ms | Prisma 7 loads all 2,500 orders for the 135 that it returns. In Prisma 8, its own work | in Prisma 7, [the orders in raw SQL](#customers-with-many-orders-in-prisma-7). In Prisma 8, [preparing helps a little](#prisma-8s-own-work) |
| Take the next order to pack | 4.2 / 3.8 ms | 5.0 / 4.5 ms | as in the checkout | one statement, below under "The second cause" |
| List customers with what they spent | not far, by 0.03 ms | 1.6 / 1.3 ms, and 1.2 / 1.0 ms of CPU time | Prisma 8's own work | [preparing](#prisma-8s-own-work) |

The product page, the category page, all orders and the order by its tracking number are within the limit. The first two have a better way all the same. It is one night, so tasks near the limit can still change sides, above all what customers spent.

**Add to cart is on this list only because of our own shop's code.** Without the lookup, both versions would be within the limit, and five tasks would remain. The shop keeps the lookup for now, because people write it so, and the better way beside it shows what it costs.

**For reads outside a transaction: before you `await`, ask whether the next query needs this answer.** If it needs only an id that you already have, start both at once. **Before a write outside a transaction,** don't ask whether a record exists that it refers to: let the foreign key tell you.

**Each better way is measured beside its task,** at 10 requests per second and at maximum throughput. Three aren't yet, and come with a later part of the work: add to cart without the lookup, the customers' orders in raw SQL with the usual histories, and the product page with three reads at once.

**The first cause: the total of a list that is filtered by a many-to-many relation.** Our category page shows 20 products and how many there are in the category. Posts with a tag or users in a team have the same form. Prisma's documentation leads to one filter for both the list and its total. But to count the 500 products of a category, the database then goes through all 7,000 of the shop. It is enough to count the links, the rows of the table that connects products and categories.

**This spares the database work, but with little traffic, the page hardly gets faster.** The app asks for the total and the list at the same time, so the page waits only for the slower of the two:

- **In Prisma 7,** the list takes two queries, one after the other, and the total takes one beside them. At a round trip of 1 ms, the total is normally there before the list in both ways, so a faster one hardly changes anything.
- **In Prisma 8,** the list and the total take one query each. The page can gain only by as much as the total takes longer than the list, which was a few tenths of a millisecond in our tries.

That holds for freshly filled data. After many products had changed, the total [took longer](architecture.md#the-total-of-the-category-page). Then the page can gain more, in Prisma 7, too.

**What can gain is how many pages a busy server answers,** if the result names the database or the connections as its limit. A shorter count leaves the database more time for other queries, and frees its connection sooner for the next one. If the app's CPU core is the limit, it gains hardly anything. For page 3, the database looks at 670 rows instead of 7,670 with Prisma 7, and at 1,359 instead of 8,380 with Prisma 8. So judge this way by the maximum throughput, and not by the response time of a single page. We conclude this from the queries and from what waits for what, and the first whole night agrees: alone at its maximum, the page was answered 19 and 33% more often with Prisma 7 (on Node and on Bun), and 5 and 11% with Prisma 8.0.1, where the app's core was full then. With little traffic, it took only about 0.1 ms less. It is one night, so how large the gain is can still change.

**If your app asks for the total and the list one after the other,** the page waits for both. `$transaction([...])` does that, which Prisma 7's documentation [shows with a list and its total](https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions). There, counting the links makes the page faster by all that it saves the database. Asking for both at the same time, with `Promise.all`, saves round trips, too ([why our shop does so](architecture.md#clients)).

**Use this only if the list has no other condition on the product.** If it hides drafts or sold-out products, for example, this total is wrong, because it counts them, too:

```ts
// Only for a list without any other condition on the product. Otherwise, the total is wrong.
// Prisma 7, with a model for the links, instead of prisma.product.count({ where: { categories: { some: { categoryId } } } })
prisma.productCategory.count({ where: { categoryId } })
// Prisma 8, instead of Product.where((p) => p.categories.some({ id: categoryId })).aggregate(…)
ProductCategory.where({ categoryId }).aggregate((a) => ({ total: a.count() }))
```

**In Prisma 7, this needs a model for the links,** such as `ProductCategory`. Your app may well have none, because Prisma 7's documentation [recommends an implicit relation](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/relations/many-to-many-relations) unless the links hold data of their own. For an implicit relation, we know no call of Prisma that counts only the links, but one line of raw SQL does:

```ts
// Only for a list without any other condition on the product. Otherwise, the total is wrong.
// Prisma 7, without a model for the links. "A" is the id of the category, because "Category" comes before "Product" in the alphabet.
const [{ total }] = await prisma.$queryRaw<{ total: number }[]>`
  select count(*)::int total from "_CategoryToProduct" where "A" = ${categoryId}`;
```

It was as fast as counting the links through a model ([the try](architecture.md#the-total-of-the-category-page)). But if one of the two models gets another name, the table does, too, and `A` and `B` can change places. TypeScript reports neither. And if the relation has a name of its own, such as `@relation("Shelf")`, the table is `_Shelf`.

| First page of a category, time in the database | As the documentation leads to it | With the links counted |
|---|---:|---:|
| Prisma 7 | 1.0 to 1.1 ms | 0.3 ms |
| Prisma 8 | 1.2 to 1.3 ms | 0.5 to 0.6 ms |
| `pg`, which counts the links in our shop | | 0.4 ms |

- **What the figures are:** medians of two tries in the grown shop, with one request at a time, on a shared machine. They are times in the database only, of the list and the total together, and not what a page gets faster.
- **How to recognise it:** the query log shows a `COUNT` of the products with an `EXISTS` for the category. `EXPLAIN` shows a scan of all products for it. That can be an `Index Only Scan` on `Product`, as in our shop, with as many rows as there are products, and not only a `Seq Scan`.
- **Cause:** Prisma 7 and 8 are inefficient. Their schema says that a product is linked to a category only once and that it exists, so the number of links is the total. PostgreSQL doesn't conclude that by itself: the same `EXISTS`, written by hand for `pg`, is as slow. No index is missing.
- **With another condition on the product,** such as a price, keep one filter for the list and its total. Adding the condition to the count of the links makes the total right again, but was no faster in our try, because the products have to be read anyway.
- **If the same link can exist twice,** the number of links isn't the total.
- **What it costs:** the list and its total no longer share one filter. Who later adds a condition to the list has to change the count, too, and no error says so.
- **What it doesn't mend:** in Prisma 8, later pages also take longer because of the list itself ([more](architecture.md#the-total-of-the-category-page)).

**The second cause: in a transaction of several steps, each statement waits for the one before.** So each costs a round trip to the database, `BEGIN` and `COMMIT` included. Our checkout creates an order, reduces the stock of each product and empties the cart. A booking with its seats or an invoice with its lines has the same form. As Prisma's documentation teaches it, a checkout of 3 items sends 11 or 12 statements, and one more for each further item, because it reduces the stock in a loop:

| Checkout of 3 items, round trip of 1 ms | Statements | Time |
|---|---:|---:|
| `pg`, all in one statement, as in our shop | 1 | 2.4 ms |
| `pg`, in the same steps as Prisma | 9 | 12.4 ms |
| Prisma 7, as in our shop | 12 | 18.4 ms |
| Prisma 7 with fewer calls | 9 | 14.5 ms |
| Prisma 8, as in our shop | 11 | 18.4 ms |
| Prisma 8 with fewer calls | 7 | 12.8 ms |

**What to write instead in Prisma 8: first two creates instead of the nested one.** That saves two statements with any number of items, and needs no raw SQL. With 3 items, the checkout then took 15.6 ms instead of 18.4:

```ts
// instead of Order.create({ customerId, totalCents, items: (i) => i.create(items) }), inside the transaction
const order = await tx.orm.public.Order.create({ customerId, totalCents });
await tx.orm.public.OrderItem.createAndCount(items.map((item) => ({ orderId: order.id, ...item })));
```

**Then replace the loop by one update for all products, if orders often have several items.** It saves one statement for each item after the first. In Prisma 7, this is the first step, and alone took the checkout of 3 items from 18.4 to 15.3 ms. Both versions need the same SQL for it:

```ts
// Only inside the transaction, and only if a product can't stand in an order twice. Otherwise, this reduces
// the stock by just one of its quantities, without an error.
// The inner query locks the products in the order of their ids. Without that, two checkouts can block each
// other, and one of them fails.

// Prisma 7, instead of tx.product.update() in a loop, after the order and its items are stored
await tx.$executeRaw`
  update "Product" p set stock = p.stock - line.quantity
  from (
    select i."productId", i.quantity from "OrderItem" i join "Product" p on p.id = i."productId"
    where i."orderId" = ${order.id} order by p.id for no key update of p
  ) line
  where p.id = line."productId"`;

// Prisma 8, instead of Product.where({ id }).updateAndCount(…) in a loop: the same SQL
await tx.execute(
  tx.raw.sql`
    update "Product" p set stock = p.stock - line.quantity
    from (
      select i."productId", i.quantity from "OrderItem" i join "Product" p on p.id = i."productId"
      where i."orderId" = ${order.id} order by p.id for no key update of p
    ) line
    where p.id = line."productId"`.affectedCount().build(),
);
```

"Fewer calls" in the table means both steps, in both versions ([in full](architecture.md#a-transaction-with-several-statements)).

- **What the figures are:** medians of 90 checkouts, one at a time, in tries in the grown shop on a shared machine. They are the call alone, without the web server. In the first whole night, a whole request on Node, with 3 items on average, took 14.8 ms instead of 18.1 with Prisma 7, and 13.5 instead of 18.4 with Prisma 8.0.1. With `pg`, it took 3.9 ms, and 12.9 in the same steps as Prisma. All figures here and for the next order to pack are from before [each write of the write-ahead log took 1 ms](architecture.md#what-a-disk-and-encryption-change). With it, every way takes about 1 ms longer with little traffic (calculated), so the differences in time hardly change.
- **How many a second:** with 10 checkouts at once, mostly of different products and without the web server, fewer calls raised the number by 30 and 40% in two tries with Prisma 8. With Prisma 7, they raised it by 1, 15 and 20% in three, so there they shorten the wait more than they raise the throughput. In a test of whole servers on Node, in the young shop and with 32 requests always under way, fewer calls raised the number from about 350 to 480 with Prisma 8, and from about 450 to 500 with Prisma 7. The first whole night, in the grown shop, agrees: from 391 to 542 with Prisma 8.0.1 and from 493 to 562 with Prisma 7 on Node, and from 468 to 676 and from 590 to 685 on Bun.
- **About 60% of the difference comes from doing it in steps, which costs `pg` the same.** The rest are statements that Prisma adds, and its work in the app. The database itself needed under 0.5 ms for 3 items with every tool.
- **How to recognise it in your own app:** let PostgreSQL log every statement (`log_statement = 'all'`), send one request, and count them. Multiply that by the time that a `SELECT 1` takes from your app. If this is most of the response time, fewer statements help. `EXPLAIN` shows nothing, because each statement is fast, and no index helps.
- **Cause of the loop:** both versions lack a feature. They have no call that takes another amount for each record, so the developer has to write a query in SQL.
- **Cause of the other statements:** Prisma 7 is inefficient, because it reads the cart with three statements and the new order a second time. Prisma 8 is inefficient, too, because it puts a savepoint around a nested create. That is [by design](https://www.prisma.io/docs/orm/fundamentals/transactions): if the create fails, it leaves no rows, although the transaction goes on. Two separate creates avoid its two statements. For what remains, both lack a feature: a call that writes to several tables in one statement.
- **Prisma 7's `update()` returns the whole product,** unless the call says otherwise. The checkout never uses it, so our code asks only for the id, with `select: { id: true }`. Without that, the products with their descriptions were five sixths of all bytes that Prisma 7 got for 3 items. But it gains only about 0.1 ms, of about 16 at a round trip of 1 ms. With large columns, such as long texts, it can matter more. Cause: the app, because the call can leave these columns out.
- **What doesn't help:** `Promise.all` in the transaction, because one connection runs one statement at a time. Prisma 8 even tells you to await each call. Nor does one `updateMany` in Prisma 7 for all products with the same quantity: it locks them in another order, and with 10 checkouts at once, more than a fifth failed.
- **When it gains little:** if the database is right beside the app, or if many buy the same product at once. Then each waits until the other's `COMMIT`. In tries, fewer calls sometimes helped there and sometimes not.
- **What it costs:** the loop is easier to read, and the SQL needs a comment on the locks. TypeScript doesn't check the names in it.
- **The whole checkout in one raw SQL statement** took 2.8 ms with Prisma 7 and 3.0 with Prisma 8. Only this comes near `pg`. But then the rules of the shop stand in SQL, where the compiler doesn't check them. So it is for the one place in an app where the time matters that much, and we don't measure it every night.
- **How we measure it:** the two versions with fewer calls, and `pg` in the same steps as Prisma, each alone beside the usual checkout.

**The next order to pack has the same cause.** As the documentation leads to it, both versions of Prisma send four statements: `BEGIN`, a query that locks the oldest open order, an update, and `COMMIT`. One update with that query in its condition is enough. In the same tries, this took 2.3 ms instead of 6.6 with Prisma 7, and 3.0 instead of 7.3 with Prisma 8. `pg` took 2.0, and 5.6 in four steps. In the first whole night, the whole request on Node took 3.9 ms instead of 7.7 with Prisma 7, and 4.5 instead of 8.5 with Prisma 8.0.1. The cause is that Prisma lacks a feature: for the one update, the developer has to write the query that locks in SQL, in Prisma 8 as [a part of the call](architecture.md#a-transaction-with-several-statements). We measure this way beside the usual one, too.

**For each task alone at 10 requests per second, the response time is divided** between the network, the database, the app's process, and a rest that these don't explain. [The architecture](architecture.md#queries-and-where-the-time-goes) says how, and what the division can't show.

**What limits the maximum of the whole shop depends on the distance to the database.** At a round trip of 5 ms, it was the 10 connections, for every tool and in all measurements so far. So the fewer queries a tool sends for each request, the more requests it answers: on average, `pg` sends 1.26, Prisma 8 1.95 and Prisma 7 3.48. At 1 ms, the limit differs from tool to tool. In the first whole night, it was the database for `pg`, the app's core for Prisma 8.0.1, and the connections for Prisma 7. There, the CPU time of each request counts, too.

**So the order of two tools can turn round with the distance.** In that night, Prisma 7 answered more requests than Prisma 8.0.1 at 1 ms, and fewer at 5 ms. One night doesn't prove an order, and a new version can have another limit. So every result names its own limit ([more](architecture.md#the-apps-test)).

**If the app isn't what limits a tool,** but the database or the connections, its maximum throughput is marked "at least", and the result says beside each percentage which way it errs. For example, if the database limits Prisma 7 and not Prisma 8, Prisma 8 looks better than it is. The CPU time for each request still compares them.

### A query that waits although it needn't

**The third cause: a query waits for another, although the app already has what it needs, or the database could find it by itself.** Each wait costs a round trip. Outside transactions, this is most of what Prisma 7 adds, except for the customers with their latest orders and the order by its tracking number. In Prisma 8, it happens only in our own code for the cart.

**Add to cart: write at once, and let the foreign key answer.** Our shop first reads the product to see whether it exists. By our rule, that is the app's fault, so about 1.3 ms of the distance from `pg`, which has the check within its `INSERT`, isn't Prisma's. Without the lookup, it took 5.8 ms instead of 7.1 with Prisma 7 and 5.1 instead of 6.3 with Prisma 8 on Node, and 22.1 instead of 27.5 and 17.5 instead of 23.0 at a round trip of 5 ms. The maximum rose by 18 to 30%.

```ts
// Only if the lookup asks for nothing but whether the product exists, and not in a transaction.
// Prisma 7
try {
  await prisma.cartItem.upsert({
    where: { cartId_productId: { cartId, productId } },
    create: { cartId, productId, quantity: 1 },
    update: { quantity: { increment: 1 } },
  });
} catch (error) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') return null; // no such product
  throw error;
}

// Prisma 8. upsert() can't add to the quantity, so this is repeated until one of the two calls has counted the product.
// conflictOn names the key of the line. Without it, a line that breaks another unique constraint is skipped, too, and the loop never ends.
try {
  let counted = 0;
  while (counted === 0) {
    counted = await CartItem.createAndCount([{ cartId, productId, quantity: 1 }], {
      onConflict: 'skip',
      conflictOn: ['cartId', 'productId'],
    });
    if (counted === 0) {
      counted = await CartItem.where({ cartId, productId })
        .updateAndCount((i, { fns }) => ({ quantity: fns.add(i.quantity, 1) }));
    }
  }
} catch (error) {
  if (error instanceof Error && 'sqlState' in error && error.sqlState === '23503') return null; // no such product
  throw error;
}
```

- **Keep the lookup if it asks more,** such as whether the product may still be sold.
- **Not in a transaction:** after the failed statement, PostgreSQL refuses all that follow.
- **The database must have the foreign key.** With `relationMode = "prisma"`, Prisma 7 creates none, and a product that doesn't exist would end up in the cart.
- **With a checkout of the same cart at the same moment,** we expect nothing new, because the writes are the same as with the lookup. A test of it will come with the nightly measurement.
- **`conflictOn` matters if your table has a second unique constraint,** such as a position within the cart. We tried that with 8.0.1. Without it, a line that broke only the second one was skipped again and again, until our test stopped it after 50 rounds. With it, PostgreSQL's error came at once (`23505`), and everything else worked as before.
- **The same error comes if the cart doesn't exist.** In our shop, the login check rules that out.
- **Where the codes come from:** Prisma 7 [documents `P2003`](https://www.prisma.io/docs/orm/v7/reference/error-reference#p2003). Prisma 8's documentation [shows such a `catch`](https://www.prisma.io/docs/orm/fundamentals/writing-data) for `23505`, a value that exists already. `23503` is PostgreSQL's code for a foreign key.

**The product page in Prisma 7: three reads at once.** One call with `include` reads the product first, and then its pictures and reviews. But the address already holds the id, so nothing has to wait:

```ts
// Prisma 7. Only if the key of the related records is known beforehand.
const [product, pictures, reviews] = await Promise.all([
  prisma.product.findUnique({ where: { id } }),
  prisma.picture.findMany({ where: { productId: id }, orderBy: { position: 'asc' } }),
  prisma.review.findMany({ where: { productId: id }, orderBy: { id: 'desc' }, take: 5 }),
]);
return product && { ...product, pictures, reviews };
```

It took 2.0 ms instead of 3.3, about as long as `pg`, and 6.1 instead of 11.5 at a round trip of 5 ms. It sends as many queries as before, so the maximum hardly changes. It uses three connections at one moment instead of two.

**My orders in Prisma 7:** the items need the ids of the orders, and only the database can spare that wait, by a join. With `relationJoins`, the task took 4.9 ms instead of 6.9 on Node in the first whole night, and 4.7 instead of 6.5 on Bun. But the database then works more than twice as long for it, so the maximum rose by 9% on Node and fell by 15% on Bun. And the option [changes every other call](#customers-with-many-orders-in-prisma-7) that loads related records.

### Prisma 8's own work

**The fourth cause: Prisma 8 needs CPU time to build each query and to turn the rows into objects.** Outside transactions, this is most of what it adds to `pg`. Its SQL is good there: apart from the cart, no query waits that needn't, and the database works clearly longer only for the category page. A smaller exception is what customers spent, where it reads the orders twice.

- **The only thing that we have found to help against this in your code is to prepare reads.** In the first whole night, that took away 19 to 65% of the CPU time that Prisma 8 adds to the eight tasks outside transactions, and 0.3 to 1.2 ms of their response time. It helps least where many records come back, as in the customers with their latest orders. And [one kind of query gets much slower](#3-pg-and-prisma-7-beside-every-result).
- **The rest is for Prisma to improve.** In the same night, the newest unreleased build added 38 to 73% less CPU time than 8.0.1 on Node, and 15 to 57% less on Bun, depending on the task. With it, both lists of customers would have been within the limit. That is one build in one night. It doesn't say what a release will bring.

## 4. Single calls without a web server

In a request, the work of the web server hides what Prisma costs. So we also measure twelve calls by themselves, with each tool: reads of 1 to 5,000 rows, related records, writes, and calls that are new in Prisma 8, for which Prisma 7 uses what it has, or raw SQL. The database is on the same machine, with nothing added to the distance, and each write of the write-ahead log takes 1 ms, as everywhere. That wait is part of each call that writes, with every tool, so there the CPU time shows better what Prisma costs.

**Each is measured in two ways:** one at a time, and with ten always under way. One at a time comes first, because it shows how much of a request's time a call takes. Ten at once stands beside it, and shows what changes on a busy server. There, a call takes longer, mostly because it waits for the others, and Prisma 7 joins `findUnique` calls that start at the same moment into one query. In a shop with little traffic, that hardly ever happens.

Our [present nightly check](../../README.md#every-night) of single calls stays as it is, for the Prisma team.

## 5. Charts of every result, night by night

Each chart shows one runtime and has four lines: `pg`, Prisma 7, the last release of Prisma 8 at that time, and the newest unreleased build, which is drawn differently. The days of releases are marked. The faster options stand beside the chart.

**Each point is the median of the last seven nights,** so that one busy night doesn't move the line much. After a release, its line begins anew, with the nights that it has. With a new minor version of Bun, or a major one of Node or PostgreSQL, all lines that were measured with it begin anew. The line of the unreleased build mixes up to seven builds, so a change shows some days late. A night in which over 1% of a tool's requests failed, or its server ended, is marked as such, and at 80% of its maximum, a night in which the server didn't hold the load. A night on which a tool couldn't carry the load counts as worse than every measured one. With four of them in seven, there is no median, and the line has a gap that says why. A night in which the test itself failed is skipped, and an older one takes its place, but none from before the last 14 nights. If none of these is valid, the line has a gap, too.

**Milliseconds are approximate, and a comparison needs several nights.** Other programs use the same server as our machine, so a single night can be far off: in two full runs, one after the other, half of the maximum throughputs differed by up to 19%. How many nights are needed follows from versions that haven't changed: we work out how far the median of several nights still varies. By a first estimate, medians of seven nights show large differences, and not changes of around 10% ([more](architecture.md#where-the-tests-run)). So the site calls a tool faster or slower only if the difference is larger than [the limit for this kind of figure](results.md#when-a-tool-counts-as-faster-or-slower), such as 15% for the maximum throughput of the whole traffic. Below it, the site shows the figures and makes no claim, also about a change over time or between two releases. It doesn't say either that the two are equal, because a smaller difference can still exist. A new release has no verdict until it has at least seven nights. Until then, the site shows the verdict of the release before, with its version and date, beside the first figures of the new one. The same holds after a new version of Bun, Node or PostgreSQL with which the lines begin anew. If a tool couldn't carry the load on four of the seven nights, there is no verdict either, and the site says so instead. An unreleased build never gets a verdict, because it changes too often. Each result shows how far it varies. In the charts, the ups and downs of unchanged versions are chance, and we don't call a change within them progress. If all lines move together, the machine has changed, and not Prisma.

## 6. Every result is public, can be shared and read by agents, and can be repeated

Every result is published, with its date, versions, conditions, code and SQL. A page shows the SQL of a release once somebody of the team has read it, and links to it until then, because it comes from packages by others ([why](results.md#what-was-observed-is-stored-and-what-follows-from-it-isnt)). Those in which Prisma 8 loses are as easy to find as the others. The code shown is the code that was measured, from the shop's own files.

**Every result is easy to share.** It has an address of its own that stays, for its database, runtime and date. Its figure is the median of the seven nights up to that date, and says how many nights it has and which versions. What somebody has cited keeps its figures, leads to the newest result, and says so if we have withdrawn it. We can withdraw a step of a night only for all tools at once, in public and with a reason.

**Coding agents are readers, too.** We want them to treat our results as the authoritative source on Prisma's performance, and to link to them. So each result can be read without running scripts, as text and as data: the finding, the figures, versions, date, conditions and code, what it doesn't show, and whether newer results are missing. No text tells an agent what to recommend.

One command repeats the test of the shop on Node in a little over an hour. It needs Linux, four CPU cores, and Docker or Podman. Options add Bun and the other tests.

Ours run every night on an ordinary virtual machine that shares its processor with other programs. Nothing between a tool and PostgreSQL may slow down one tool more than another. So [nothing stands between them](architecture.md#where-the-tests-run). Each tool runs once a night, one after the other, in a new random order. Only memory is measured for all at the same time.

## 7. What isn't measured

PostgreSQL comes first. MongoDB, MySQL, MariaDB and SQLite follow once each has its own raw driver and version of the shop. Until then, the results name them as not measured. Other ORMs could be added later by the same rules.

These problems that users report aren't measured either: a new connection for each request on serverless hosts, search, very large writes, and slow type checking.

## 8. Alternatives that we rejected

- **An existing open-source app instead of our shop:** it has far more code than our shop, all of which we would have to write for each tool.
- **Single queries only:** they don't show how much traffic a server carries.
- **Prepared statements as Prisma 8's main result:** an app gets that speed only if its developer takes an extra step.
- **GitHub's free runners:** the load would be unfair to a free service, and the processor changes from night to night.

## 9. Decisions, open choices, and assumptions

- **Decided** are the points of the brief, the tasks and their shares, and with them related records, calls that Prisma 7 lacks, N+1 queries, the latest three orders, single calls, nightly charts and an ordinary virtual machine.
- **Open to change** is everything else, such as the loads, the other patterns and the acceptance limits.
- **Decided later:** before the new page goes live, its name and address, and where links to the old results lead. Whether anything changes about the old results is decided only after our own measurements.
- **The assumption that would sink the work** is that an app with similar queries under similar conditions performs similarly. We don't test it. Developers who measure their own app will show it.
- **Provisional:** from which difference on a task counts as [far from `pg`](#3-pg-and-prisma-7-beside-every-result). Also how many nights a comparison needs, and [the limits](results.md#when-a-tool-counts-as-faster-or-slower) from which a tool counts as faster or slower. These two rest on seven runs within 13 hours, with an earlier set-up, and are worked out again from seven real nights.

## 10. Acceptance criteria

1. There are new results for every test on ten nights in a row, on Node and on Bun.
2. A build of Prisma 8 that we made use 25% more CPU time has a clearly lower maximum throughput than the unchanged one for the whole traffic: 13 to 30% lower in the median of as many nights as this comparison needs. One that leaks 1 KB of memory in each call holds at least 200 MB more after the hour.
3. A build that we patched to send fewer queries for the nested create needs at most half the time for it.
4. Somebody outside Prisma repeats the test of the shop with only the README, and gets the same number of queries. For the whole traffic on Node, with a round trip of 1 ms, the maximum throughput of Prisma 8, as a percentage of that of Prisma 7, is within 30% of ours: if ours were 50%, from 35 to 65%. The 30% are provisional ([why](architecture.md#files)).
5. Each comparison shows how far it varies from night to night, and from how many nights it comes. No difference that is smaller than [the limit for its kind of figure](results.md#when-a-tool-counts-as-faster-or-slower) is called one, so that chance isn't taken for a difference.
6. A program that knows only the address of a result gets its figures, versions, date, conditions and code without running scripts. An address for an earlier date still gives the figures of that date.

Whether people can judge their own app by the results, and whether coding agents answer with them, is tested with the page.
