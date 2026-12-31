# What each page of the site says, and its title

**Draft.** The titles are still being tested with readers who see nothing else.

The sentence comes first, as one would answer a colleague who asks what is on the page. The title is the shortest form of it that still says so when it stands alone beside "Prisma Performance". For a task, the term that developers use comes first, and then what is measured. **The heading of a page is shorter than its title.** The heading stands on the page, where its section is in sight, such as "Latest related records of each row". The title below is for search results and shared links. In [pages/](pages/README.md), it is the field `search-title`.

Titles without "speed" read like tutorials, and those with only the shop's example like features of a shop. The example stands in the line below the title. People are from [people.md](people.md), the numbers are the [questions](questions.md).

| Page | Who, question | What one finds there | Title |
| --- | --- | --- | --- |
| **The example app** | everybody 11 | What the online shop is that all results come from: what its shoppers and its staff do, how often, the query behind each, its data, and what a real shop has beyond it | The example app: an online shop with the queries that most apps have |
| **Section: Benchmarks** | Nora 1, 3 | How fast an app is that uses Prisma ORM, measured with an online shop that we built for testing, compared with the same app on Prisma 7 and with plain SQL through the `pg` driver | Benchmarks: how fast Prisma 8 is |
| b1 | Nora 1 | How long the example app takes to respond as it gets more requests per second, and how many it can handle at most | Prisma 8 under load: response time and maximum throughput |
| b2 | Nora 1 | How much memory the server process of the example app needs, on Node and on Bun: with few requests, with many, over an hour, and during a large export | Memory use of a Node.js or Bun server with Prisma |
| b3 | Nora 1 | How long a newly started server takes until it sends its first response, and until it reaches its normal speed | Server startup with Prisma: first response and warm-up |
| b4 | Nora 3 | How much time and CPU time Prisma adds to a query, compared with the same query sent through `pg` | Overhead of Prisma compared with the pg driver |
| f1 | Nora 3 | If one creates a record with related records in one call, Prisma sends a query for each of them. How long that takes | Nested create: query speed when Prisma sends one query per record |
| f2 | Nora 3 | Concurrent lookups by id become one query in Prisma 7, and one each in Prisma 8. How long that takes | Concurrent lookups by id: query speed without batching in Prisma 8 |
| f3 | Nora 3 | Prisma has no call that creates or updates many records at once. How long it takes one by one | Bulk upsert: query speed without a call for it |
| f0 | Nora 3 | What Prisma does slowly for a reason of its own: every query on a busy server, because each needs more CPU time than on Prisma 7, and three kinds of queries that it multiplies: nested creates, concurrent lookups by id and bulk upserts | Queries that Prisma itself runs slowly |
| b5 | Nora 1 | Speed of reading a product with its pictures and latest reviews | One record with several relations: query speed |
| b6 | Nora 1 | Speed of reading 20 products of a category, of which each product can have several, and their total number | Pagination with total count: query speed |
| b7 | Nora 1 | Speed of finding products by a word in the name and a price range | Text search with a price filter: query speed |
| b8 | Nora 1 | Speed of reading the latest 10 orders with their items and products | Nested relations: query speed |
| b9 | Nora 1 | Speed of reading 50 customers, each with the latest 3 orders | Latest related records of each row: query speed |
| b10 | Nora 1 | Speed of reading 50 customers, each with the number and the sum of their orders | Counts and sums of related records: query speed |
| b11 | Nora 1 | Speed of reading a product, updating the cart and reading the cart | Upsert between two reads: query speed |
| b12 | Nora 1 | Speed of creating an order, reducing the stock and emptying the cart in one transaction | Transaction with several writes: query speed |
| b13 | Nora 1 | Speed of locking the oldest open order that nobody else has locked | Job queue with SKIP LOCKED: query speed |
| b14 | Nora 1 | Speed of reading a page of all orders, each with its customer | List with a to-one relation: query speed |
| b15 | Nora 1 | Speed of finding one order by a column that has an index | Lookup by an indexed column: query speed |
| b17 | Nora 1 | Speed of adding up the orders of each of the last 30 days, as for a chart, and how to write it, because the ORM has no call for it | Totals grouped by day: query speed |
| b16 | Nora 1 | Speed of creating 100 products in one call | Bulk create: query speed |
| **Section: Best practices** | Nora 2 | How to write queries that stay fast, with the slow and the fast code for Prisma 8 and Prisma 7, and the time of both | Best practices: how to write fast queries |
| p0 | anybody 2 | For symptoms such as "timed out fetching a connection", the likely causes in an app with Prisma, and what to do | Troubleshooting slow queries and timeouts in an app with Prisma |
| p1 | Nora 2 | How to find N+1 queries that the code doesn't show, which calls of Prisma send them by themselves, and how to load related records in one query | Avoiding N+1 queries with Prisma |
| p2 | Nora 2 | What it costs to read all records, or all related records, and how to limit them | Limiting how many rows a query returns |
| p3 | Nora 2 | What a filter or a sort order costs without an index, and how to add one | Adding indexes for filters and sorting |
| p4 | Nora 2 | Why later pages of a list get slow with an offset, and how to use a cursor | Cursor pagination instead of offset pagination |
| p5 | Nora 2 | What it costs to create records in a loop, and how to create them in one query | Bulk create instead of create calls in a loop |
| p6 | Nora 2 | Why other requests wait or fail when a transaction waits for another service, and how to avoid it | Long-running transactions that block other requests |
| p7 | Nora 2 | What to write as long as Prisma is slow at nested creates, concurrent lookups by id and bulk upserts | Workarounds for slow nested creates, concurrent lookups and bulk upserts |
| **Section: Upgrading** | Daniel 4, 5 | What changes in performance when an app moves from Prisma 7 to Prisma 8. The steps of the upgrade are in the documentation | Upgrading from Prisma 7: what changes in performance |
| u1 | Daniel 4 | How many requests per second the example app handles, and how long they take, on Prisma 7 and on Prisma 8 | Throughput under load: Prisma 7 compared with Prisma 8 |
| u2 | Daniel 4 | How long each kind of query in the example app takes, on Prisma 7 and on Prisma 8 | Which queries are faster in Prisma 8 than in Prisma 7, and which are slower |
| u3 | Daniel 5 | What one can write in one Prisma 8 query, and needs several calls or raw SQL for in Prisma 7: counts and sums of related records, and row locks. The code and the speed of both | New in Prisma 8: row locks, and sums of related records |
| u4 | Daniel 4 | Two things that Prisma 7 does by itself and Prisma 8 doesn't: it batches concurrent lookups by id, and it ends a transaction after 5 seconds. And what to do about it | No longer in Prisma 8: batching of lookups by id, and a time limit for transactions |
| **Section: Progress** | everybody 6 | How the performance of Prisma 8 has changed since its first release | Progress: how performance changes with each release |
| g1 | everybody 6 | How many requests per second the example app handles and how long they take, for each release of Prisma 8 | Throughput and response time of each Prisma 8 release |
| g2 | everybody 6 | How long each kind of query in the example app takes, for each release of Prisma 8 | Query speed in each Prisma 8 release |
| g3 | everybody 6 | The same for the newest build of Prisma 8 that isn't released | Performance of the newest unreleased Prisma 8 build |
| **Section: How we measure** | Priya 7–9 | How the tests work, and why one can rely on them | How we measure: check our results or repeat them |
| m1 | Priya 7 | The server, the versions, the loads, the network, and the rules that keep the comparison fair | Test conditions: server, versions, load and rules |
| m5 | Nora 1 | How to read a result, which figures a developer can expect to see in an app of their own, which are only an upper bound, and which depend on the machine | What our results mean for your own app |
| m2 | Priya 8 | Why we announced Prisma 8 as 42% faster and find it slower here, and the conditions that change which version is faster, with our results for them | Why benchmarks disagree about Prisma 7 and Prisma 8 |
| m3 | Priya 9 | The command, what it needs, and how close the results should be to ours | Running the benchmarks yourself |
| m4 | Priya 7 | Databases, ORMs and problems for which there are no results here | What these benchmarks don't cover |
| **For everybody** | Marta 10, agents | Every result, in one list | All benchmark results |
| | agents | Every page as Markdown, for people and coding agents | Each page as a Markdown file |
| | agents | Every result as JSON | All benchmark results as JSON |
