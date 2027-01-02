# Results: what is stored for each measurement

*This is the only description of what the tests store, so that every question can be answered later. [spec.md](spec.md) says what we measure and why, [architecture.md](architecture.md) how. Which database stores the results isn't decided here.*

**One record is one measurement: one task, done in one way by one version of a tool, under one set of conditions, in one step of a night's run.** It holds only the figures that this step can measure. So an answer often needs several records.

For example, these records belong to the customer list in Prisma 8.1.0 on Node 24, in one night (the figures are invented):

| Step | What its record holds |
| --- | --- |
| The customer list alone, at 10 requests per second | response times (their median is 6.1 ms), CPU time, time in the database |
| The customer list alone, as many requests as possible | 310 requests per second, response times, CPU time, how busy the server and the database were |
| The whole traffic of the shop, at 100 requests per second | the response times of the customer lists among it, pauses |
| Counting queries, without timing | 2 queries, one of them the login check, 51 rows sent and their bytes, 50 customers and 135 orders loaded, besides the session, and as many in the answer, the SQL |

There is no record for the memory of the customer list, because a server's memory is measured with the whole traffic.

## What identifies a measurement

| Part | What it says | For example |
| --- | --- | --- |
| **Task** | What the app needs, whichever tool provides it, and the version of this definition. The whole traffic of the shop is a task, too, and the share of each request belongs to its definition. So are a cold start, a warm-up, an export, and a single call. Tasks outside the traffic, such as finding an order by its tracking number, have no share | the customer list: customers, each with their latest 3 orders |
| **Way** | The code that does the task, with the options that it relies on, and [its role](#the-role-of-a-way). For the whole traffic with a faster option, also the tasks that are sent as in the main way, because the option would slow them down | one call that includes the orders; main way |
| **Tool** | Name, version and all its packages, the commit of an unreleased build, and whether it was the last release or the unreleased build that night | Prisma 8, 8.1.0, last release |
| **Conditions** | Runtime, database, whether it is the young or the grown shop, with the size of each, how many open orders it had when the run began, and the rows that are there only for the slow patterns, such as the large category, the size of the task (what its definition leaves open, such as how many orders a customer is created with, and **how many orders each customer in the list has:** 1,000, or the usual mixture. Where queries are counted, also how many items a checkout has, and whether a product is already in the cart, each with its share of these requests in percent, because the other steps mix these sizes), **the indexes** (those of the shop, or which one was added or missing, the same for all tools in a comparison), round trip, connections, CPU cores and memory of the server, the settings of PostgreSQL, and [how long each write of the write-ahead log (WAL) takes at least](architecture.md#what-a-disk-and-encryption-change). Records without this length had no delay. **Records of counted queries differ here:** their round trip is 10 ms, because each answer is held back for so long, and they have no cores or memory, because the server isn't limited there, and no length of a write, because nothing is timed. So whoever looks for the timed records that belong to them leaves out these four and the size of the task | Node 24, PostgreSQL 18, the grown shop: 10,000 customers with 50 orders each on average, and 5,000 products with 50 reviews each, 50 customers in the list with the usual mixture of orders, 1 ms, 10 connections, 1 core, 2 GB, 1 GB of buffers, 1 ms for a write of the write-ahead log |
| **Step and load** | Which [step of the run](#the-steps-and-what-each-measures) it was, and what was sent. In the whole traffic, also the version of its shares | this request alone, 10 per second |
| **Run** | An identifier, the date and start, the machine, the versions of its system and of the benchmark's own code, what PostgreSQL ran in (the container engine with its version, and its network), how long a small commit took before the run (the median of 200), and the order of the tools, which is random | the run of 3 February 2027 |

## The role of a way

The same task needs different code in different tools: SQL with `pg`, sometimes two calls in Prisma 7, one in Prisma 8. So two tools can't be compared by the same code, but by the same role.

| Role | Where | What it is |
| --- | --- | --- |
| **Main way** | all tasks except the export | how users of this tool do the task, as its documentation teaches. Each tool has exactly one. For `pg`, it is good SQL |
| **Faster option** | some tasks | another way that takes an extra step, such as prepared statements, `relationJoins`, several bulk creates instead of a nested one, a count of the links instead of the products in a category, a checkout with fewer calls, or SQL sent through Prisma. It isn't faster in every case: without the right index, `relationJoins` can be slower, and so is the prepared statement for [the next order to pack](architecture.md#a-prepared-query-that-is-slower) |
| **Slow way** | tasks with a slow pattern | the code that makes an app slow, such as a loop with a query for each customer |
| **One of several** | the export | reading all rows at once, in a loop, with `cursor`, or page by page. None of them is the main way, so each has a name, and tools are compared by the same name |

**A slow way belongs to a task, beside its main way.** If Prisma itself does the task slowly, its main way is the slow one, and a faster option stands beside it, where there is one. `pg` has a slow way only where its users can write the same, such as a loop, or a checkout in several steps.

These are the thirteen slow patterns, and how each is stored:

| Task | Pattern | What is slow | What stands beside it |
| --- | --- | --- | --- |
| List customers with their latest orders | N+1 queries in a loop | a slow way | the main way: one call that includes the orders, with a limit. It isn't always the better one [in Prisma 7](spec.md#customers-with-many-orders-in-prisma-7) |
| The same, and list the products of a category | no limit | a slow way | the main way, with a limit |
| List customers with their latest orders | the latest 3 orders in one call | the main way of Prisma 7 | its faster options, `relationJoins` and the orders in raw SQL |
| List all orders | offset pagination | a slow way. In Prisma 8, it is slow mostly because Prisma also looks up the customers of the skipped orders | the main way: cursor pagination. With Prisma 8, also a faster option: first only the ids of the page |
| | 50 concurrent lookups of the customers | a slow way. In Prisma 8, it is slow because Prisma doesn't batch the lookups. Prisma 7 does | the main way: one call that includes the customers |
| List customers with their latest orders | missing index on a foreign key | the main way without the index | the main way with the index of the shop. For Prisma, the code is the same, and the condition differs. `pg` has another main way without the index, two statements, because its usual one is slow there. So what it gains isn't the index alone |
| Find an order by its tracking number | missing index | the main way without the index | the main way with the index of the shop. The code is the same, and the condition differs |
| List customers with their latest orders | an index without the column that sorts | the main way with the index of the shop, on the customer | the main way with an index on customer and order id. The code is the same, and the condition differs |
| Check out with a payment | long-running transaction | a slow way: the payment service is called inside the transaction | the main way: a short transaction reserves the stock and creates the order, then the service is called, and a second transaction confirms or cancels the order |
| Add 100 new products | N+1 queries that write | a slow way: a create for each | the main way: one bulk create |
| Load a supplier's price list | bulk upsert | the main way of Prisma 7 and 8: an upsert for each | a faster option: one SQL statement, sent through Prisma |
| Import a customer with 20 orders | nested create | the main way of Prisma 7 and 8 | a faster option: one create and two bulk creates |
| Sales by day | adding up in the app | a slow way: all orders of these days are read | the main way: grouping in the database, by the SQL query builder in Prisma 8 and raw SQL in Prisma 7 |

**An everyday task can have a second way without being one of these patterns.** Both ways are measured alone, at 10 requests per second and at the maximum. The second one is first sent for 5 seconds in each shop, which aren't stored, because the warm-up of the server sends only the main way. The two tasks outside the whole traffic get the same 5 seconds. In the whole traffic, only the main way is sent. So far, there are four:

| Task | Tool | Main way | Second way, with its name in the records |
| --- | --- | --- | --- |
| List the products of a category | Prisma 7 and 8 | counts the products of the category, as Prisma's documentation leads to | a faster option, `links counted`: counts the links between products and categories |
| Check out | Prisma 7 and 8 | a nested create, and an update for each product in a loop | a faster option, [`fewer calls`](architecture.md#a-transaction-with-several-statements): two creates and one update |
| | `pg` | one statement | a slow way, `same steps as Prisma`: each step of Prisma's main way in a statement of its own |
| Take the next order to pack | Prisma 7 and 8 | a query that locks the order, and an update, in a transaction | a faster option, `one statement`: one update with that query in its condition |

**Three more come with a later part of the work:** add to cart without looking the product up, in Prisma 7 and 8, and in Prisma 7 the customers' orders in raw SQL with the usual histories, and the product page with three reads at once. Each is a faster option ([why these](architecture.md#the-everyday-tasks-compared-with-pg)).

**Whoever shows what `links counted` gains shows the maximum.** The page asks for the list and the total at the same time, so at 10 requests per second its response time [can hardly change](architecture.md#the-total-of-the-category-page), and doesn't show what the database is spared.

**The whole traffic with prepared statements keeps a query plain if preparing makes its task slower alone,** and its way names each task that is therefore sent as in the main way. That holds for Prisma 8 and for `pg` with named statements. So far, there is one, in Prisma 8: the next order to pack. Prepared, it has records only as a task alone, as a faster option that is slower. The plain call stands beside it as the main way. Whoever shows the whole traffic with prepared statements also shows this pair, because it is what preparing this query costs its task. In the records, the option of Prisma 8 is named `prepared queries`.

**A way may return more than the task needs.** An app wants to show 20 products. The slow way reads all 2,000, and the main way 20. Both do the task, and each is checked against the answer that its own code should give.

## The steps, and what each measures

| Step | What is sent | Figures |
| --- | --- | --- |
| **Warm-up** of each new server | the whole traffic, as many as possible, for four minutes | CPU time of a request, every 5 seconds. It falls until the server has reached its normal speed |
| **Each request alone, little traffic** | 10 per second, in the grown and in the young shop, all in random order | response times, CPU time, time in the database |
| **Each request alone, maximum** | as many as possible, with 32 always under way | requests per second, response times, CPU time |
| **Whole traffic** | 100, 200 and 400 per second, and 80% of the tool's maximum for the whole traffic | for the whole traffic: response times, CPU time, pauses. For each request within it: response times |
| **Whole traffic, maximum** | as many as possible, with 32 always under way, with 1 ms and with 5 ms to the database | for the whole traffic: requests per second, response times, CPU time, pauses, highest memory. For each request within it: response times |
| **Memory** | the whole traffic at 10 per second for ten minutes, then at 100 for an hour. An export of 100,000 order items, in each of its ways, each with a new server | memory only: after the ten minutes, every 10 seconds during the hour, and on Node also what is still in use right after each full garbage collection. For an export, the highest value. All tools run at the same time during the traffic, so their response times don't count |
| **Slow queries** | each way alone, most of them in two sizes, such as 2 and 20 orders for the nested create. 50 answers each, or 250 for the main way of adding products, loading a price list, importing a customer and sales by day. The answers before that, for warming up, aren't stored. 10 per second, or less for all tools and both ways if one of them [can't carry that](architecture.md#cases-and-new-servers). Two ways are compared only at the same rate. They run on fresh copies of both shops, so that every tool finds the same orders. If the slow way sends many queries, both ways also run with 5 ms to the database, in the large size only | response times, CPU time, time in the database |
| **The long-running transaction** that waits for a payment service, one of the slow queries | 10 and 50 checkouts per second, each with the slow way (the call to the service inside the transaction) or the main way (between two short ones). Meanwhile, 10 product pages per second | for the product pages and the checkouts: response times, and how many failed. The product pages show what others notice when the checkouts hold all connections. At 50 per second, their time depends on how long the load lasts, so it is shown with the 30 seconds and the share of failed checkouts. The response times of the checkouts leave out those that failed, so they don't compare the tools |
| **Single calls** | twelve kinds of call, each by itself, without a server: one at a time, and with ten always under way. Each has a record of its own | CPU time, duration. [One at a time leads](architecture.md#single-calls). With ten, the duration is mostly waiting for the others. Five kinds [end at a number of calls](architecture.md#single-calls), so a step can be shorter than the five seconds that its record names. Its real length is the number of calls divided by the calls per second |
| **Counting queries** | every way of every request, slow query and single call, in each size, one at a time. The checkout with 1, 2, 3, 4 and 5 items, and "add to cart" with a product that is already in the cart and one that isn't. Each answer of the database is [held back for 10 ms](architecture.md#queries-and-where-the-time-goes), which shows what waits for what | SQL, number of queries, how many stand in the longest chain in which each waits for the one before, and for each query, in the order in which they were sent, the rows that the database looked at, and the rows that it returned, with their bytes as PostgreSQL sends them, and the number of records in them, by model, those within JSON included. For the whole request, the number of records in the server's answer, by model. [Tools are compared by the records, and not by the rows](architecture.md#queries-and-where-the-time-goes). For a tool, add up the records of all queries of the request, without the session of the login check. If the records can't be counted, only their numbers are missing, and a message says why. The numbers of a single call hold for one at a time: with ten under way, Prisma 7 can join several `findUnique` calls into one query. Also the request that was counted, such as `GET /categories/8?page=3`. No times. Each size has a record of its own |
| **Cold start** | 20 starts | time to the first answer |

**The highest memory counts only at the maximum of the whole traffic with 1 ms to the database.** It is the most that the server has used since its start. Before this step, there was mainly the warm-up, with the same traffic. The steps after it, also the maximum with 5 ms, run on the same server, so their value says nothing about them and is never shown.

**A request within the whole traffic has a record of its own,** under the task of this request. So the checkout has one record alone and others from the traffic.

**The whole traffic at 10 per second has no response times.** They are worked out from those of the requests and their shares.

**A maximum is an upper bound for a real app,** which does more work of its own for each request. That takes the same time with each tool, so the tools also lie closer together there. Whoever shows a maximum says so.

**Whoever shows the maximum of a task alone that writes adds a note,** with every tool, in every way and on both runtimes: "A commit in PostgreSQL waits until its write-ahead log (WAL) is on disk. Our database is in memory, so we make each such write take at least 1 ms, about as long as on Amazon's standard network disk. With a slower disk, this maximum would be lower, and with a faster one higher. That matters most for tools that leave part of the app server's CPU unused at this maximum, such as `pg`." That holds for checking out, adding to the cart and taking the next order to pack, and not for the whole traffic, which the delay changes little ([calculated](architecture.md#what-the-delay-changes)).

**Whoever shows the duration of a single call that writes says that it includes this wait,** and shows the CPU time beside it: "Each of these calls ends with a commit, which waits until PostgreSQL's write-ahead log (WAL) is on disk. Our database is in memory, so we make each such write take at least 1 ms, with every tool. The duration includes this wait. The CPU time doesn't, so it shows better what the tool itself costs." Without this, the tools would look more alike than they are, most of all with ten under way.

## Which measurements can be compared

| Question | What differs | What must be the same |
| --- | --- | --- |
| Is the last release of Prisma 8 faster than Prisma 7, and how far are both from `pg`? | the tool, and with it the code | the role, everything else, and the nights. For slow queries, `pg` always stands there with its main way |
| What does the better code gain? | the role: slow way and main way, or main way and faster option. For an index, the condition, with the same role | the tool, everything else, and the nights |
| Which part of the checkout's distance from `pg` comes from doing it in steps, and which from Prisma? | the way of `pg`: the slow way, in the same steps as Prisma, stands between its main way and Prisma's main way | everything else, and the nights |
| Does a tool load more than another for the same task? | the tool, and with it the code. Compare the records loaded, beside those in the answer, and not the rows. A tool with more may load what the task doesn't need, or [work something out in the app](architecture.md#queries-and-where-the-time-goes) that another does in the database. If the records are the same, compare the bytes: a difference from `pg` of up to about a quarter says nothing, and a larger one is a reason to look at the columns in the SQL | the role, the size of the task, the request that was counted, and the size of the shop with its open orders. One night is enough, unless a version changes |
| Does it get slow as the data or the traffic grows? | the young or the grown shop, the size of the task with the length of the histories in it, or the load | everything else, and the nights |
| Has Prisma 8 become faster? | the run and the version | everything else. `pg` and Prisma 7 in the same runs show whether the machine changed, and [the limits](#when-a-tool-counts-as-faster-or-slower) say from when on it is a change |

- **Milliseconds are approximate,** because other programs use the same machine, and because users have other processors. Comparisons between the tools can be relied on from as many nights as [they need](architecture.md#where-the-tests-run).
- **What is compared is the median of the last seven nights for each tool, and never a single night.** Within a night, one tool can meet a busy neighbour that another doesn't. Over several nights, that evens out, more or less, and each answer says how far its nights vary. A night on which a tool [couldn't carry the load](#when-a-tool-couldnt-carry-the-load) is valid and counts. After a release, its median begins anew. [A verdict](#when-a-tool-counts-as-faster-or-slower) needs seven valid nights.
- **Our runs with different container engines or networks, or with another length of a write of the write-ahead log, never go into one median or one line of a chart.** Each can change the results, and [not for all tools alike](architecture.md#where-the-tests-run). If one of them changes, every median begins anew. Then [no verdict from before is shown](#when-a-tool-counts-as-faster-or-slower) either. A new version of the same engine is only marked. Somebody else's run may have another engine: it is compared with ours only by [the number of queries and the ratio of Prisma 8 to Prisma 7](architecture.md#files).
- **A new minor version of Bun, or a major one of Node or PostgreSQL, also begins every median anew** that was measured with it, because it can change the speed, and not for all tools alike. Bun can change its speed in minor versions, too. Any other new version of these three is only marked. Until the new medians have seven nights, [the last verdict stands](#when-a-tool-counts-as-faster-or-slower), as after a release.
- **At the maximum and at 80% of it, each tool has another load.** So response times from these steps aren't compared between tools. The requests per second at the maximum are.
- **From the step at 80%, a page shows two things:** on how many of the last seven nights the server held this load, and the median response time over the nights. It shows no p95 or p99. The load was *not held* on a night if over 1% of the requests failed, if the server ended, or if answers were delayed for over 2 seconds without a break, which the stored pauses show. A night with over 1% failed requests has no response time and counts as [worse than every measured one](#when-a-tool-couldnt-carry-the-load), so the number of nights always stands beside the median. The reason for this is that [a disturbance of the machine can be enough here](architecture.md#the-apps-test), with every tool. For the same reason, the number of nights isn't compared between tools: a tool that held its load on more nights may only have met fewer disturbances.
- **If the definition of a task changes, its line in the charts ends, and a new one begins.** If only the shares of the requests change, that is true for everything measured in the whole traffic, and not for the requests alone.

## When a tool couldn't carry the load

**A night on which a tool couldn't carry the load is valid, and counts as worse than every measured one.** That is so if the load was above 80% of its maximum, if over 1% of its requests failed, or if its server ended in this step. If its server never started, or ended in its warm-up, that is so for every step of the night, because the tool could serve nothing at all. The process of the [single calls](architecture.md#single-calls) counts by itself: if it ends or stops answering properly in its warm-up, that is so for all single calls. Later, that is so only for the step in which it happens, and those after it are skipped. If such nights were left out, a slow tool would keep only its good ones. An example with invented maxima of the whole traffic, in requests per second:

| | Seven nights | Median |
| --- | --- | ---: |
| Prisma 8 | 1190, failed, 1250, 1230, failed, 1240, 1220 | 1220 |
| Prisma 7 | 1400, 1380, 1420, 1410, 1430, 1410, 1390 | 1410 |

The ratio is 1.16, so Prisma 7 is clearly faster. If two older nights with 1240 and 1250 took the place of the failed ones, it would be 1.14, and there would be no clear difference.

- **How the median is found:** the nights are sorted from the best to the worst, and these stand behind all others, whether a high or a low number is good. With an even number of nights, the median is the mean of the middle two, and there is none if one of them is such a night.
- **Beside the median stands how many there were,** such as "failed on 2 of 7 nights".
- **With four of seven, there is no median,** and so no ratio and no "faster" or "slower". The comparison says "no figure", and why.
- **A page says that a tool fails at a load only if it failed on at least four of the last seven nights,** at whichever load. It failed on a night if over 1% of its requests did, or if its server ended in this step, ended in its warm-up, or never started. Nights above 80% of its maximum never count towards this, because nothing was sent then. If there are four of those, the page says that the load is above 80% of the tool's maximum. For a mixture, it gives both numbers, such as "failed on 2 of 7 nights, and on 2 the load was above 80% of its maximum". With fewer than seven nights, it also says on how many. Long delays alone are no failure: for the step at 80%, the page then says, for example, "held on 3 of 7 nights".

**A night is skipped only if it says nothing about the speed:** the test failed, the build wasn't installed, the answers were wrong, or nothing was sent, for one of these three reasons: the server had ended in an earlier step after its warm-up, it was still busy with an earlier step, or its maximum isn't known, which decides the load. Nobody knows how these steps would have gone. So a server that ends after its warm-up fails only the step in which it ended. But the tool can be the cause, so its median may come from its good nights only. So the number of skipped nights and the reason stand beside the figure, such as "not measured on 3 of 10 nights, because its server had ended".

**A median uses the last seven valid nights, and may reach back 14 nights for them,** that of the answer included. So it also bridges more than seven skipped nights. With fewer than seven valid ones, it comes from those that there are. Without any, there is no figure.

**For the highest memory, a night on which the server ended in this step counts as worst, too,** because it may have needed more than its 2 GB. So does one on which it never started or ended in its warm-up. A night on which only requests failed is skipped, because that says nothing about the memory. The number of these nights and the reason stand beside the figure.

**That a test failed follows from the records by a fixed rule, and never from a person.** It failed if all three released tools failed there, `pg`, Prisma 7 and Prisma 8, and nothing else worked either, or if `pg` answered wrongly in its main way. Nothing works, for example, if no server starts. But the test did run, and the failures are results, if the unreleased build or [a faster option](#the-role-of-a-way) worked, or if one of them answered wrongly or wasn't measured because the load was above 80% of its maximum. If one of the three has no result there, the failures of the others count as theirs. Otherwise, a failure of both versions of Prisma would be taken for one of the test whenever `pg` wasn't measured. It holds for one step of one task under its conditions, and not for the whole night. The measuring program also records it if an error of its own ended a step. If a person decided it, we could turn a failure of Prisma into one of the test. A person can only [withdraw a step](#when-a-night-turns-out-to-be-faulty-later), for all tools at once.

## When a tool counts as faster or slower

**A tool counts as faster or slower only if the difference is larger than the limit for this kind of figure.** The verdict on two tools, or on a change over time, is one of three, and is worked out from the records:

| Verdict | What it means |
| --- | --- |
| **A clear difference,** and its direction | The figures are beyond the limit, and have been for as many nights as step 4 asks for |
| **No clear difference** | The figures are within the limit, or not beyond it for long enough. This doesn't say that the two are equal: one can still be faster by less than the limit, even on every night |
| **Too few nights** | The nights don't suffice for a verdict yet, such as after a release. This says nothing about the difference |

The data keep the three apart. None of them is given if one of the two [has no median](#when-a-tool-couldnt-carry-the-load), because it couldn't carry the load on four of the seven nights: the comparison then says "no figure". Nor is one given to a figure without a limit, to response times and CPU times at 80% of the maximum, to an unreleased build, to a change over time of `pg` itself, or to a change between nights with different versions of `pg`. Which words a page uses is decided with the page, but it claims a difference only for the first, and never that two tools are equal. The two figures always stand there.

The limits are:

| Figure | Limit | And at least |
| --- | --- | --- |
| Median response time, alone at 10 requests per second | 15% | 0.3 ms |
| CPU time of a request, for the whole traffic at its maximum | 20% | |
| CPU time of a request, at the other steps, except at 80% of the maximum | 30% | |
| Maximum throughput of the whole traffic | 15% | |
| Maximum throughput of a request alone | 30% | |
| p95 | no verdict | |

A verdict is reached in this way:

1. Take the last seven nights that are valid for both, with the same version throughout, and the median of each. A night on which one of them, or both, [couldn't carry the load](#when-a-tool-couldnt-carry-the-load) is among them. They may reach back 14 nights, that of the answer included. The limits are worked out for seven nights, so with fewer there are too few for a verdict. The page shows these two medians beside its verdict. If one differs from the median that the tool has from its own last seven nights, the page says why.
2. Divide the larger by the smaller. With a limit of 15%, the result has to be over 1.15.
3. For a response time, the difference must also be over 0.3 ms. For a task of 2 ms or more, the 15% say that already. For a shorter one, chance alone can move the difference by nearly as much.
4. There is a clear difference only once the figures have been beyond the limit, in the same direction, for several nights in a row, each night with its own last seven. It ends on the first night on which they aren't. So no difference below the limit ever counts as one, and the verdict on a pair near the limit changes less often. A night that isn't valid for both, or on which the comparison is "no figure", is skipped: it neither counts nor breaks the row. How many nights it takes is one setting beside the limits. It is settled from the first weeks of real nights, and until then it is one night, so the verdict follows the limit at once.

**After a release, the last verdict stands until the new version has one of its own.** The last verdict is always one of the first two, a clear difference or no clear difference, and never "too few nights". It is shown with the versions that it is about and its date, beside the first figures of the new version. Until its seventh night, the new version has too few nights. If its difference is then within the limit, there is no clear difference. If it is beyond, the nights are still too few until step 4 is met, or until the difference falls within the limit. If there is no verdict from before, the page shows only the figures. If a version is replaced before it has a verdict, it never gets one. This holds for a new release of each of the two tools, and for a new version of [Bun, Node or PostgreSQL](#which-measurements-can-be-compared) with which the medians begin anew. **It doesn't hold if we change the container engine, the network or the length of [a write of the write-ahead log](#which-measurements-can-be-compared):** then no verdict from before is shown, because it would stand beside figures that were measured under another condition of ours.

**The same limits hold for a change over time or between two releases.** There, the two medians come from different nights, each from seven of its own, and a busier week of the machine looks like a slower tool. So the ratio to `pg` in the same nights must have changed by more than the limit in percent, too. That needs the same version of `pg` on both sides. Without it, there is no verdict on the change. `pg` itself gets no such verdict, because there is nothing to hold it against. A new release is compared with the last one before it that had seven nights.

**The newest unreleased build gets no verdict,** because it can be another one every night. The median of its last seven nights can mix seven builds, so it is true of none of them. A page shows its figures and its line in the chart, and says that they are from several builds. Its changes get a verdict once they are released.

**Where the limits stand:** in the table above and, for all pages, only in the code that works out the verdict. No page has a limit of its own. If a limit changes, the new one holds for all answers from then on, and for the charts. An answer for an older date keeps its verdict, and the limit that it names.

**Figures that aren't in the table,** such as memory or the response times at 100 requests per second, have no limit yet, and so no verdict. The numbers of queries and records need none, because they don't vary with the machine. For the bytes, [a quarter](architecture.md#queries-and-where-the-time-goes) is the limit.

**The limits are provisional.** They come from [seven full runs with an earlier set-up](architecture.md#where-the-tests-run), which had three of the tasks, and only a round trip of 1 ms for the tasks alone. So the limits aren't tested for the slow patterns, which have fewer answers. We had also seen the first whole night before we chose the limits for the CPU time. They are all worked out again when there are seven real nights, for the slow patterns and for changes over time, too, and with the nights on which a tool couldn't carry the load. With three of those in seven, the median is the worst of the measured nights, and a disturbance of the machine can cause them, too. So we then also look at how often two equal tools would be called different because of them.

- **Why the maximum of a request alone has a wider limit:** we drew runs at random from the seven and counted how often two equal tools would be called different. With 15%, that never happened for the whole traffic, but for a request alone in 6% of the draws on average, and in 17% in the worst case. With 30%, the worst case was 7%.
- **Why the CPU time has a wider limit:** it varied two to four times as much as the median response time. With 30%, two equal tools would be called different in 1 to 2% of the draws on average, depending on the step, and in 9% in the worst case.
- **Why the CPU time has a limit in percent only:** it varies in proportion to its size, also where a request costs only 0.1 ms. A smallest difference of 0.3 ms would hide large differences between cheap requests, such as 0.3 against 0.5 ms, and made the worst case hardly better.
- **Why the CPU time has a narrower limit for the whole traffic at its maximum:** it varied less there, and with 20%, no draw called two equal tools different. A change over time was wrongly found in 1.4% of the draws on average and 4.5% in the worst case with 5 ms to the database, and in none with 1 ms. The throughput of the same step has a narrow limit, too, 15%. This rests on few comparisons, because the whole traffic is only one task.
- **Why the p95 has no verdict:** it rests on the 13 to 15 slowest answers of a night, and its limit would have to be about 50%. That would hide almost every difference between the two versions of Prisma.

## What was observed is stored, and what follows from it isn't

A rule may change later, and must then hold for past nights, too. Ratios, medians, the p95, how much results vary from night to night, what limited a server, whether it held a load, whether a tool counts as faster, and whether something is fast enough are therefore worked out when somebody asks. The one exception is pauses: what counts as one is decided on the night. This has to be stored, because nobody can measure a past night again:

- **All response times as a count for narrow ranges,** each at most 1% wide, such as 4.00 to 4.04 ms. Any median or percentile follows from that.
- **Each single value,** where something is measured several times in a run, such as 20 cold starts.
- **What the counts don't show, because they have no order:** when each pause began, how long it lasted, how many answers it delayed, and from which delay on it counted as a pause; the memory during the hour, every 10 seconds; and the CPU time of a request during the warm-up.
- **The load that was reached:** requests per second, how many failed and why, and how late they were sent. At the maximum, how many were under way instead.
- **The state of the machine in each step:** how busy the server's core, the database's cores and the sender of the requests were, how busy the sender's core was with everything that ran on it, and the round trip before and after. Whatever runs on that core can hold a tool back when it is full. At the maximum, also how often all connections were in use, and how often a query waited for one. With little traffic, asking the server for that would change its result.
- **The time in the database and the CPU time of the app,** for each request alone with little traffic, and for slow queries. The time on the network isn't measured by itself. It follows from the round trip that was measured before and after the step, and the longest chain of queries. If a task is counted in several sizes, each chain counts by its share. For a request, [the three stand beside the mean response time](architecture.md#queries-and-where-the-time-goes), with the rest that they don't explain. They are means, because medians don't add up. For slow queries, the response time isn't divided.
- **The reason for each missing figure.** If over 1% of the requests of a step failed, its record also has the state of the machine, the response times of the answers that came, how late the requests were sent, and the pauses, which help to find where the failures came from. They are never shown as a result of the tool, because they leave out the requests that failed. The busy cores are averages over the whole step there, with the time in which nothing but failures came.
- **How many carts and open orders each server used up in each shop,** and how many there were, because a run fails when they run out. Those for requests that were prepared and never sent count, too. Counting queries and the slow queries have copies of the shops of their own, and don't count. A server that ended early has used up less than usual, so its numbers don't show how many it needs.

**What limited a maximum** follows from the state of the machine, by [the rule in the architecture](architecture.md#the-apps-test). For a median over several nights, it is what most of the measured ones name, or else not known.

**SQL is stored once for each night,** under an identifier that follows from its text. So the same SQL has the same identifier in every night, and a change shows. **Code is stored once for each version.** The records refer to both. The answers of the server aren't stored after they have been checked. Comparisons of two versions that the Prisma team starts by hand don't stand among the nightly results.

**Some texts in the records are by others:** the messages of errors, the SQL, and the names of the processor, the system and the packages. The machine that measures runs many packages by others, so these texts can say anything. A page or an issue never shows them as they are, and never puts them into HTML, Markdown or a link. **SQL may be shown once a person has read it:** somebody of the Prisma team reads the SQL of each release, and puts a copy into this repository. A page shows this copy, and never the text from the records. Until then, it says that the SQL isn't shown yet, and links to the results file. For unreleased builds, it always links. The messages of errors are never shown. Messages and SQL have at most 20,000 characters, and the names of the processor and the system 100. What was longer ends with "[cut off here]". Control characters become spaces, except line breaks and tabs, which belong to the SQL.

**Everything else is checked before it is published.** Each number is a number, and each other name is one that the benchmark knows or has an exact form, as a version or a time. The results of a night with anything else, with a field that nobody knows, or without any measurement are refused as a whole. No check can tell whether plausible numbers are true.

**All nightly records are kept for good,** also those of unreleased builds.

## What a person writes

- **That a step of a night is withdrawn,** for all tools at once, with the date and the reason.
- **Which SQL they have read,** as a copy of it in this repository.
- **Who causes a slow query,** also in an everyday task that is [far from `pg`](spec.md#3-pg-and-prisma-7-beside-every-result), with the date and the SQL that they judged. If a new version sends other SQL, somebody has to judge again. A cause counts as confirmed only once this SQL has been read.
- **A description of each task by which developers recognise it in their own app:** what it reads or writes, whether it loads related records, and how many records come back.

## A missing figure has a reason

| Reason | What the reader learns |
| --- | --- |
| The load is above 80% of the tool's maximum, so it wasn't measured | With this tool, a server is nearly full or too small for this load. The night [counts as worse than every measured one](#when-a-tool-couldnt-carry-the-load) |
| The server needed more than its memory | This task needs a larger server |
| The tool returned wrong data | Don't rely on this version for the task. The median skips this night |
| Over 1% of the tool's requests failed, or its server ended or never started | How many requests failed, and on how many of the last seven nights. [From four nights on](#when-a-tool-couldnt-carry-the-load), that the tool fails at this load. This is a result: it is shown where the figure would be, or beside the median, in which the night counts as worse than every measured one |
| Not installed: this build of Prisma couldn't be installed that night, while the others were measured | Nothing about its speed. The median skips this night |
| The test itself failed, [by a fixed rule](#when-a-tool-couldnt-carry-the-load): `pg`, Prisma 7 and Prisma 8 all failed and nothing else worked, `pg` answered wrongly, or there was an error that isn't the tool's | Nothing about the tool. The median skips this night. If none of the last 14 nights is valid, there is no figure |
| Fewer than 200 answers in a night, too few for a p95, as for a slow query, or at 100 requests per second for a task with a share of 2% | Only the median is reliable |
| Nothing was sent in this step, because the server had ended in an earlier step after its warm-up, or was still busy with one, or because its maximum isn't known, which decides the load | Nothing about the tool at this load. The step before says what happened. The median skips this night |
| Left out on purpose, such as a faster option at 200 requests per second | That there is no result, and why |
| No test for it exists yet, such as for another database | That there is no result |

## When a night turns out to be faulty later

For example, a test was wrong, and nobody noticed for a week. Its records are neither deleted nor changed. A person withdraws the step, in public, with the date and the reason, and always for all tools at once, even if the fault was in the code for one of them. So nobody can take out a single bad result.

- **An answer for an old date keeps its figures and says that they were withdrawn,** why, and where the newest result is. Whoever follows a link that somebody cited sees the number that was cited, and that it was wrong.
- **The newest answer stays as it was, too,** and gets the same notice. A corrected one is worked out without the withdrawn step, and has an address of its own.
- **All later answers and the charts leave withdrawn records out.**

*Rejected:* working out the old answer again without the faulty night, because then a cited number changes without a word.

## What has to be quick to look up

1. The medians of the last seven nights for one task, for all tools and ways.
2. One figure of one task over all runs, for a chart.
3. The main ways of all tasks for two tools, as medians of the last seven nights.
4. A comparison as it was on a given date: the medians of the seven nights up to then, with the number of valid nights among them, and the versions of that time. Somebody who has cited a result links to this, and it must not say something else later.
5. One record with everything that belongs to it, at an address that can be sent to somebody.
6. [The last verdict](#when-a-tool-counts-as-faster-or-slower) on two tools, with its versions and date, also when a newer version has been released since.

**Addresses begin with the product,** such as `/orm/customers-with-latest-orders`. The address adds it, and a record doesn't store it, because all of them are about Prisma ORM. If the Prisma platform is measured later, its records name their product, and those without one are about the ORM.

Somebody who repeats the tests gets records of the same form, with their own machine in them, and can lay them beside ours.
