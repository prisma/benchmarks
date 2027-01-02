# Prisma ORM benchmarks

How much CPU time does an ordinary Prisma ORM call cost? This repository measures it for Prisma 8, next to Prisma 7 and the raw [`pg`](https://node-postgres.com) driver, on ten requests of a small shop: read a customer, list customers, read an order with its items, sign up, check out, and so on.

The queries are plain ORM calls, written the way the documentation teaches them. Nothing is prepared or tuned. You can run it yourself with one command.

## Run it

You need Linux, [pnpm](https://pnpm.io/installation) 10 or later, two processor cores, and Docker or Podman.

```bash
git clone https://github.com/prisma/benchmarks
cd benchmarks
pnpm install
pnpm compare
```

This compares `pg`, Prisma 7 and the last release of Prisma 8. It takes about 20 minutes, and the machine should have little else to do meanwhile. The command downloads what it needs:

- **Node** in the version that we measure with, whichever you have. It goes to pnpm's store, like all packages.
- **PostgreSQL**, in a container that is removed at the end. Its image stays in Docker or Podman, under the name `postgres`.
- **[`oha`](https://github.com/hatoo/oha)**, which sends the requests, as released on GitHub and checked against a checksum in this repository.

It sends no usage data, and switches that of the measured tools off.

To use a PostgreSQL of your own, version 16 or later, set `SHOP_DATABASE_URL` to an **empty** database. The benchmark fills it, and changes and deletes rows in it. It refuses a database that has other tables.

**On macOS** the command works with a PostgreSQL of your own, but we don't trust its numbers: on the virtual Macs that we tried, two copies of one build differed by up to 11% on one request. We haven't tried it on a real Mac, or with a container on macOS.

## Read the table

This is one of the tables that the command prints: Node's CPU time per request, as a share of what `pg` takes. It comes from `pnpm compare 8.0.1` on a standard ARM machine of GitHub Actions on 27 December 2026, with Prisma 7.10.1 and `pg` 8.23.1. [Our reference runs](reference-report.md) have the other tables, and the results of 13 more machines.

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |           100% |           219% |           256% |           262% |
| customers                  |           100% |           188% |           352% |           342% |
| names                      |           100% |           205% |           380% |           378% |
| export                     |           100% |           174% |           434% |           440% |
| loop                       |           100% |           186% |           504% |           498% |
| order                      |           100% |           351% |           350% |           358% |
| account                    |           100% |           369% |           380% |           380% |
| signup                     |           100% |           224% |           307% |           303% |
| edit                       |           100% |           226% |           344% |           341% |
| checkout                   |           100% |           269% |           335% |           348% |
| all ten                    |           100% |           234% |           359% |           360% |

The requests are:

| Request | What it does |
|---|---|
| `customer` | reads a customer by id |
| `customers`, `export` | read 50 and 500 customers |
| `names` | reads three columns of 50 customers |
| `loop` | adds up the ids of 500 customers in a loop over the result |
| `order` | reads an order with its customer and items |
| `account` | reads a customer with the last 10 orders and their items |
| `signup`, `edit` | create and change a customer |
| `checkout` | creates an order with three items, in a transaction |

- **`pg`** is the driver that both versions of Prisma use here. It shows what the same work costs without an ORM.
- **`8.0.1 (copy)`** is the same build measured a second time. Whatever lies between the two is noise. Believe no difference that isn't clearly larger.
- **It shows servers that have been busy for about a minute.** One that has just started, or that has little to do, costs more, and Prisma 8 above all. [What it doesn't show](#what-it-doesnt-show) has the figures.
- **`all ten`** is the geometric mean of the ten shares above it, so each request counts alike. The sum of the times would mostly show `export` and `loop`, which read 500 rows and take several times as long as the others. A run of fewer requests doesn't have this row.

**These are shares of a small web request, and not of the call alone.** The CPU time includes what Node needs to receive the request, and to send the answer as JSON. That part is the same for every client, so it brings all of them closer together. The calls alone lie further apart: Prisma further from `pg`, and Prisma 8 further from Prisma 7, than this table shows.

Compare clients by their shares, not by their microseconds, which depend on the machine. Each share is worked out in every round, and the table shows the median of the rounds. The last table that the command prints also shows the middle half of the rounds in brackets, such as `94% (91–99)`.

### Compare your table with ours

Measure the version that ours is about, because `pnpm compare` takes the last release, which may be newer and have other numbers:

```bash
pnpm compare 8.0.1
```

**Expect other numbers and the same picture.** Shares depend on the processor. This is what should hold on yours too, for Prisma 8.0.1 and 7.10.1:

- Over all ten requests, Prisma 8 takes roughly one and a half to two times the CPU time of Prisma 7.
- The gap is widest where many rows are read: about twice or more for `export` and `loop`.
- It is much smaller where related rows are read. For `order` and `account` it can come near to nothing.
- Over all ten requests, Prisma 7 takes two to three times the CPU time of `pg`, and Prisma 8 three to five times.

We saw this in all [14 runs](reference-report.md#all-runs), on AMD EPYC, Intel Xeon and ARM Neoverse server processors. We haven't tried a desktop or laptop processor.

If yours shows something else, please open an issue with the whole report. It names the versions, the processor and the rest that we need.

## What it doesn't show

- **How long a request takes, or how many a server can answer.** It measures the CPU time of the Node process only. The time that PostgreSQL works, and that the network takes, comes on top and is often larger.
- **Prepared queries and hand-written SQL.** Both cost less than a plain call, and this benchmark is about plain calls.
- **Other databases, large results and long-running servers.** The largest request reads 500 rows, and each server gets about a minute of load.
- **What quiet periods and little traffic cost.** Since versions 24.23.0 and 26.14.0, Node collects garbage in a special way when a process has been quiet for some seconds, to give memory back, and throws away optimised code with it. When work returns, that code is compiled again. This concerns every program, but Prisma 8 more than Prisma 7: in one trial with pauses it lost 363 functions, Prisma 7 lost 148 and `pg` 90. For Prisma 8 it took about half a second of CPU time after a pause. It also happens without a pause, when there is little traffic: over 200 seconds at 5 requests per second, Prisma 8 took 22% and 32% more CPU time in two trials, and Prisma 7 took 8% more in one. At 20 per second, Prisma 8 took 16% more. These are a few trials on a busy machine, so the percentages are rough. Our servers wait while the others take their turns, so the table would show this effect by chance. That is why we start them with `--no-memory-reducer`, which switches it off. So the table shows what a server pays that has been busy for about a minute. With little traffic, Prisma 8 costs more than the table says, and the gap to Prisma 7 is probably wider.
- **Other versions of Node.** The command measures with the one in `package.json` and refuses any other, because each may cost something else.
- **Small differences.** In our 14 runs, two copies of one build differed by up to 8.8% on one request, and by up to 1.4% over all ten. Mostly it was 1 or 2%, but any difference below those two may be chance. More rounds help: `--rounds 10`.

### A server that has just started

Node optimises the code of a new process while it runs, so the first calls cost more. This hits Prisma 8 harder than Prisma 7. We followed new servers on six machines for four and a half minutes of load, with all ten requests in turn. This is the CPU time per request over all ten, as a share of what the same client takes once its cost stays level:

| Load so far | `pg` | Prisma 7 | Prisma 8.0.1 | Prisma 8.0.1 as a share of Prisma 7 | The same for the three writes |
|---|---:|---:|---:|---:|---:|
| the first 6 seconds | 116% | 132% | 137% | 168% | 152% |
| 6 to 12 seconds | 99% | 112% | 117% | 177% | 175% |
| 12 to 30 seconds | 99% | 101% | 106% | 173% | 166% |
| **30 to 54 seconds, which our tables show** | 100% | 101% | 105% | 170% | 162% |
| level, after 3.5 to 4.5 minutes | 100% | 100% | 100% | 167% | 153% |

These are medians, and the machines lay up to about 10% on either side. The writes are `signup`, `edit` and `checkout`.

This was a trial of its own, which `pnpm compare` doesn't repeat. It measured in the same way, but one round without a warm-up, with 45 turns for each request instead of four. It kept the cost of every turn, and made the rows fresh again after every fifth. The samples are in [`trials/new-servers`](trials/new-servers), without those of a fifth client, a build of Prisma 8 that isn't released. `pnpm exec node scripts/trials/new-servers.ts` makes the table from them.

- **`pg` is level after about 6 seconds of load, and Prisma 7 after about 12,** but for `checkout`, for which it needs about a minute. Prisma 8 needs about 30 seconds for the reads, up to one and a half minutes for `signup` and `edit`, and two to three for `checkout`.
- **So our tables still show a little too much for Prisma 8:** each write costs 6 to 8% more there than it does once it is level. As a share of Prisma 7, that is about 2% over all ten requests, and 6% over the writes.
- **A server that restarts often, or a serverless function, lives in the first rows.** There Prisma 8 costs more than our tables say, and mostly more against Prisma 7, too. The time that a process needs to start, and its very first call, are not in any of these numbers.

## Compare other versions

```bash
pnpm compare latest dev                # the last release and the newest build of main
pnpm compare 8.0.1 8.1.0-dev.19        # any published versions from 8.0.1 on
pnpm compare latest --requests customer,signup --rounds 10
```

The first build is the one that is measured twice. Judge Prisma 8 against Prisma 7 only from runs with all ten requests, because a request that is measured alone gives another share.

To measure a change in [prisma/orm](https://github.com/prisma/orm), keep a build from before it, and compare your checkout with that. A name with a `/` is the path of a checkout, in which you have to run `pnpm install` first.

```bash
pnpm keep before ../orm                # builds the checkout and keeps it as "before"
# make the change
pnpm compare before ../orm
```

Kept builds are folders in `.builds/kept`. To replace one, delete it first.

## Every night

A [workflow](.github/workflows/nightly.yml) measures `pg`, Prisma 7, the last release and the newest build of `main` (`dev`) of Prisma 8 every night. **[This page](https://github.com/prisma/benchmarks/tree/nightly) shows the last night, and the course over time.** It is on a branch of its own, `nightly`, with the samples of every night.

To tell whether `dev` got slower, each night also measures one **reference**, a version of Prisma 8 that stays the same from night to night. So neither many small steps nor a new release can hide a slowdown.

- **A slowdown** is more than 3% over all ten requests, or more than 10% on one of them. It counts only when a second run, on another machine, finds the same. We tried this with planted slowdowns on eight machines, and judged each pair of them: 4% on every request was found in 21 of 28 pairs, and 12% on one request in 10 and 15 of 28, so within a few nights. Smaller ones may stay unseen. The unchanged build raised no alarm in any pair. A planted server ran 8.0.1, and after every 20 answers used so much more CPU time than they had taken. Otherwise these runs were like those of `pnpm compare`. Their samples are in [`trials/planted-slowdowns`](trials/planted-slowdowns), and `pnpm exec node scripts/trials/planted-slowdowns.ts` judges them again.
- **It opens one issue,** which every night updates while the slowdown lasts. A comment says when it got slower again. The issue closes when the cost is back within half of the limits. To accept the cost instead, add the label `accepted`: the version that the issue names then becomes the reference. Closing the issue accepts nothing.
- **A faster build becomes the reference by itself,** so that we notice when a gain is lost again. It has to be more than 3% faster over all ten requests, or more than 10% on one of them, in two runs. It may not be slower over all ten, nor more than 5% slower on any. The page says when a build is faster and didn't become the reference for that reason. To take it anyway, change `reference` in `state.json` on the branch. Like a slowdown, a gain just above the limits is found within some nights: one of about 11% on one request in 3 of 28 pairs, in the same trials. Until then, and below the limits, it isn't protected.
- **It doesn't see what the tables don't show.** A build in which only the start of a server got slower, or the return from a quiet period, passes unnoticed.
- **There is also an issue** when a run failed, and when `dev` has been behind `main` for more than a day.

New issues are assigned to the login in the repository's variable `NIGHTLY_ASSIGNEE`, or to nobody if that is empty. To start a run by hand: `gh workflow run nightly.yml`.

## How it works

- `apps/` has the ten requests for each client: `pg.ts`, `prisma7.ts` and `prisma8-requests.ts`. Each app is an HTTP server that answers `/<request>?n=<number>`. All builds of Prisma 8 run the same app, so it may use only API that the oldest one has.
- **Every client returns the same data, or there is no report.** `scripts/check.ts` compares the answers of each client, and the rows that it stored, with those of `pg`. It does so before the first round, and at the end of every round, because a client that starts to answer wrongly may look fast.
- **Every round starts new servers,** and gives each of them 30 seconds of load before it measures, with all requests in turn. Every client gets the same time, chosen for the slowest one as far as the length of a run allows. [What is left](#a-server-that-has-just-started) is said above.
- **Clients take turns.** Each client is measured alone for half a second with each request, in a random order, and the whole is done four times. The server has one core, `oha` uses the others, and PostgreSQL may use any. The rows are fresh in every round.
- **Each build is installed as you would install it,** from the npm registry, in a folder of its own. The report names the commit of prisma/orm that it was made from, and lists the packages by others of which the builds got different versions.
- The versions of Prisma 7, `pg` and Node are in `package.json`. The samples of every round, and the versions of all packages that ran, are kept in `.builds/results`. `pnpm show <file>` prints the report of such a file again.

To work on the benchmark itself, run `pnpm lint`, `pnpm test` and `pnpm typecheck`. The last one needs what `pnpm compare` and `pnpm shop:check` generate and install, so run both first. Of the former, `pnpm compare latest --rounds 1 --requests customer` is enough. On a system for which Prisma 7 has no engines, such as NixOS, set `PRISMA_SCHEMA_ENGINE_BINARY` to the path of any program: Prisma 7 looks for that engine, but doesn't run it here.

## The shop: a second benchmark, being built

The benchmark above measures the CPU time of single calls. We are building another one, which will show whether an app is fast enough on Prisma 8: an online shop under load, on `pg`, Prisma 7 and Prisma 8, each on Node and on Bun. It is still being built. [Its nights](#its-nights) are a trial.

### Check that all tools do the same work

```bash
pnpm shop:check              # with the last release of Prisma 8
pnpm shop:check latest dev   # or with any builds that pnpm compare takes
```

The command starts one web server after the other, for every way of using a tool that is measured (see "The faster options"), on both runtimes. Each gets a fresh copy of the same database. Its answers, and the rows that it stored, have to equal those of `pg` on Node. Otherwise the command shows what differs, and fails. If a server has [other ways to do a request](#other-ways-to-do-a-request), it is asked everything once more, with these requests done in them. It takes about two minutes, and longer the first time, when it downloads the packages. It needs Docker or Podman. Node and Bun come with `pnpm install`, in the versions that `package.json` names. On Node, the servers use `node:http`, and on Bun `Bun.serve`. All else is the same code.

| Task | Request | What it does | Share of the traffic |
|---|---|---|---:|
| Product page | `GET /products/<id>` | reads a product with its pictures and the latest 5 reviews | 50% |
| Category | `GET /categories/<id>?page=<n>` | reads 20 products of a category, each with its main picture, and how many there are | 30% |
| Add to cart | `POST /cart/<product id>` | looks up the product, puts one more of it into the cart, and reads the cart | 6% |
| My orders | `GET /orders` | reads a customer's latest 10 orders with their items and products, and how many there are | 6% |
| Checkout | `POST /checkout/<cart id>` | in one transaction, creates an order from a cart with 1 to 5 items, reduces the stock, and empties the cart | 2% |
| Customers with their latest orders | `GET /customers?after=<id>` | reads 50 customers, each with the latest 3 orders | 2% |
| Customers with what they spent | `GET /spending?after=<id>` | reads 50 customers, each with the number of their orders and the sum | 2% |
| Next order to pack | `POST /packing` | takes the oldest open order that nobody else is taking, and marks it | 2% |
| All orders | `GET /all-orders?before=<id>` | reads 20 orders, each with its customer | measured alone |
| Order by tracking number | `GET /tracking/<number>` | reads one order | measured alone |

All but the first two also look up the session, in a query of its own. At the end, the command shows [the queries of each request](#count-the-queries). If a product is already in the cart, Prisma 8 sends one more than for a new one, because its `upsert()` can't add to the quantity, so the shop needs two calls. That one in ten requests of "Add to cart" adds a product that is already in the cart is our assumption.

- **`shop/schema.sql`** makes 58 tables. The requests use 11 of them. The others are there because an app has many more tables than one request needs, and an ORM loads the description of all. All tools use the same tables, so whoever changes one also changes `prisma7/schema.prisma` and `prisma8/contract.prisma`. The check compares the three with `prisma db verify`. `scripts/shop/descriptions.ts` names the few differences that it lets pass, such as an index that Prisma 7 can only describe with a preview feature.
- **The indexes** are those that a new app has: one on each foreign key, which Prisma 8 creates by itself, and one for each filter that would otherwise read a whole table.
- **`shop/seed.sql`** fills them, for a young or a grown shop. Some customers order more than others: one in ten has no orders, and one in ten 3.5 times the average. The grown shop also has 50 customers with 1,000 orders each and a category of 2,000 products, the oldest of the shop. No request of the traffic asks for those.

| | Customers | Orders | Products | Reviews of each product |
|---|---:|---:|---:|---:|
| Young shop | 5,000 | 50,000 (10 each on average) | 1,000 | 10 on average |
| Grown shop | 10,050 | 550,000 (50 each on average, without the 50 customers) | 7,000 | 50 on average, none in the large category |

- **`shop/<tool>/calls.ts`** has the database calls of a tool. To add a request, add its call to `Calls` in `shop/server.ts`, write it for each tool, and for Prisma 8 also in `prepared-queries.ts`, give it a route there, and ask for it in `scripts/shop/answers.ts`.
- **Write each call as a user of the tool would,** and as its documentation teaches. For `pg`, write good SQL by hand, in one statement where that works, because `pg` shows how fast the work can be without an ORM.
- **`pnpm shop:test-check`** shows that the check works: it plants a wrong answer to each request, a wrong stored row for each one that writes, and a failure, for each tool, and expects that they are found. Run it when you change the check.

### Count the queries

```bash
pnpm shop:count              # the queries of each request, in the young and in the grown shop: about 3 minutes
```

**This shows why a request takes its time:** how many queries a tool sends for it, how many of them wait for each other, how many rows the database looks at, and whether the tool loads more than its answer needs. `pnpm shop:measure` counts them, too, so that they stand beside the times, and then `pnpm shop:show` also divides the time of each request. The command needs Docker or Podman, and measures no time, so it needs no Linux, no free processor cores and no administrator rights. So far, we have run it only on Linux with Podman. What it counts doesn't depend on how fast a machine is, so you can compare your numbers with ours.

- **Every statement counts** that reaches PostgreSQL, also `BEGIN`, `COMMIT`, savepoints, and the query that looks up the session. The checkout is counted for 1 to 5 items, and "Add to cart" for a product that is already in the cart and for a new one. "My orders" is counted for a customer with about as many orders as the average. A new shop also has customers without orders, one in ten, and for them Prisma 7 sends fewer queries.
- **The longest chain** is the number of statements of which each waits for the answer to the one before. An app waits for the network as many times. Two queries that are sent at the same moment wait only once.
- **How we find it:** a small proxy, `scripts/shop/query-log.ts`, stands between the server and PostgreSQL, and holds each answer back for 10 ms. A statement that needs an earlier answer can only be sent after that one has arrived, and one that doesn't is sent before. If an app stood still for so long, we could find a chain that is too long, so each request is counted twice, and the shorter chain is taken. It can't be too short, as far as statements wait for each other. But if a tool went to the database only to prepare a statement, without running it, the chain would not have that wait, and the time would be in the rest.
- **How we know that no query is missed:** PostgreSQL counts them, too, and a request for which the two numbers differ gets no figures.
- **The rows that the database looked at** are those that its scans read in tables and indexes, also the ones that a filter removed. They follow from the plan that PostgreSQL chose, and it chooses by statistics from a random sample. So they can differ a little between two runs, or a lot, if it takes another plan. The number of queries, the chain, and the rows and records returned don't change unless the code or the version does.
- **To see whether a tool loads too much, compare the records that it loads with those in the answer of the server.** A record counts once whether it has one column or all, and one that is sent twice counts twice. Those that the database packed as JSON into the row of another record count, too. More records than in the answer aren't always a mistake: a checkout may read the cart to work out the order. The rows can't be compared, because `pg`, Prisma 8 and `relationJoins` can pack related records, and plain Prisma 7 gets each as a row of its own. So a product page is 8 rows with Prisma 7 and 1 with the others, for the same 8 records.
- **How records are counted:** PostgreSQL says from which table each column comes, and JSON has the name of a relation in the Prisma schema. If something in the rows can't be explained in this way, the request gets no number of records, and a message says why. The rules are in `scripts/shop/records.ts`.
- **The bytes show whether a tool loads columns that nobody uses.** They are those of all rows as PostgreSQL sends them: the values, and a few bytes for each row and each value. For the same records they can differ by about a quarter, for example because JSON repeats the name of each field, and a tool can also get more because its code works in the app and not in SQL. So only a larger difference is a reason to look at the columns in the SQL.
- **The shops have the data of a full measurement, freshly filled.** With `pnpm shop:measure --short`, the grown shop has fewer carts and open orders. So the rows looked at can differ for the next order to pack, and the bytes of several requests by up to about 5%. Each result says how many open orders there were, and which request was counted. For the category, that is page 3.
- **The results** have the SQL of each statement, in the order in which they were sent. To find out what a new version changed, compare two files. Queries that are sent at the same moment may swap places, and the bytes of a checkout can differ a little, because they have the time of the order.

### The faster options

Each tool also has a way that needs an extra step. We measure it beside the plain calls, to show what the step gains:

| Tool | Option | What a developer does for it | The code |
|---|---|---|---|
| `pg` | named statements | gives each statement a name, so that each connection has PostgreSQL parse it only once | `shop/pg/named-statements.ts` |
| Prisma 7 | `relationJoins`, a preview feature | names it in the schema. Related records then come in one statement. The calls stay the same, so only the six tasks that load related records are also measured alone | `shop/prisma7/relation-joins-app.ts` |
| Prisma 8 | prepared queries | builds each query that reads once, when the server starts. Queries that write can't be prepared with the ORM | `shop/prisma8/prepared-queries.ts` |

If several builds of Prisma 8 are named, only the first one is also measured with prepared queries.

**If preparing makes a task slower alone, the whole traffic sends its query unprepared,** and the result names the task. This holds for Prisma 8 and for `pg` with named statements. `pg` has no such task so far. Prisma 8 has one, the next order to pack, which becomes many times slower in the grown shop. It is only 2% of the traffic, but prepared, it would hide what all the other requests gain. Alone, we measure it prepared as well as plain, so that you can see what it costs.

The cause is that Prisma 8 sends the `'open'` in this query as a parameter. From the sixth time on that a connection runs a prepared query, PostgreSQL may use the same plan for all values, and a plan for every status can't use the index that has only the open orders.

### Other ways to do a request

For three tasks, a server with the plain calls also has another way, which gives the same result. We measure it alone, beside the usual one, to show what the better code gains. The traffic keeps the usual one, because the documentation of the tool leads to it.

| Task | Tool | Way | What is different | The code |
|---|---|---|---|---|
| Category | Prisma 7 and 8 | links counted | The total counts the links between products and categories, and doesn't read the products. It is wrong for a list with any other condition on the product | `shop/prisma7/other-ways.ts`, `shop/prisma8/other-ways.ts` |
| Checkout | Prisma 7 and 8 | fewer calls | Two creates instead of a nested one, and one update in SQL instead of one for each product | the same files |
| Checkout | `pg` | same steps as Prisma | Each step is a statement of its own. This is slower, and shows how much of Prisma's distance from `pg` comes from the steps | `shop/pg/other-ways.ts` |
| Next order to pack | Prisma 7 and 8 | one statement | One statement locks the order and changes it, without a transaction | `shop/prisma7/other-ways.ts`, `shop/prisma8/other-ways.ts` |

A request asks for such a way by its name, as in `POST /checkout/31?way=fewer-calls`. To add one, write it into `other-ways.ts`, and name it in `scripts/shop/results.ts` and `scripts/shop/clients.ts`.

### Slow queries

Many slow apps have one of a few causes, such as a query in a loop. We write each of these patterns as people really write it, with each tool, and measure it beside the better code. These are the patterns of four tasks that the shop has anyway:

| Task | What is slow | The better way | Sizes |
|---|---|---|---|
| Customers with their latest orders | queries in a loop: one for the orders of each customer | one call with a limit. For customers with 1,000 orders each, Prisma 7 loads all of them for it, so there its better way is the orders in raw SQL. With these, the loop and the SQL are measured with the index that the SQL needs, on the customer and the order id | 10 and 50 customers, and 50 with 1,000 orders each |
| | no limit: all orders of each customer | the same | 50 customers, with 50 orders each on average and with 1,000 |
| | the index on the customer is missing. `pg` reads the orders in a second statement then, because its usual one would be slow | the index | 50 customers |
| | the index on the customer doesn't have the order id, by which the latest orders are found | an index on both | 50 customers, with 50 orders each on average and with 1,000 |
| Category | no limit: all products | a page of 20 | 500 and 2,000 products |
| All orders | offset: a later page by its number | a cursor: the orders before the last one seen. For an app that needs page numbers, first the ids of the page and then its orders: with Prisma 8, which otherwise looks up the customers of all the orders that it skips, too | pages 2 and 1,000 |
| | concurrent lookups: one for the customer of each order, all at the same time | one call that includes the customers | 10 and 50 orders |
| Order by tracking number | the index on the tracking number is missing | the index | 50,000 orders in the young shop, 550,000 in the grown one |

Five more tasks are in the shop only for such a pattern, and aren't part of the traffic. For two of them, the usual code of Prisma is the slow one, and the better way is a faster option that takes more work to write:

| Task | The usual way | The other way | Sizes |
|---|---|---|---|
| Add new products | one call for all of them | slow, creates in a loop: one for each product | 10 and 100 products |
| Load a price list: change the products that exist, and create the others | Prisma 7 and 8: one upsert for each product, in a transaction. `pg`: one statement | faster, for Prisma 7 and 8: one SQL statement | 10 and 100 products |
| Import a customer with their orders | Prisma 7 and 8: one nested create. `pg`: one statement for each table | faster, for Prisma 7 and 8: three creates, one for each table | 2 and 20 orders |
| Sales by day | the database groups the orders and adds them up | slow, adding up in the app: reads every order of these days | 7 and 30 days |
| Check out with a payment | reserves the products, asks for the payment without a transaction, and then confirms the order or cancels it | slow, payment in the transaction: it stays open until the payment has come, and keeps one of the 10 connections | 10 and 50 checkouts per second |

Nobody is really asked for the payment: the server waits for 300 ms, as for an answer of a payment service.

- **The usual ways of these five are in `shop/<tool>/more-calls.ts`,** and the faster options in `other-ways.ts`.
- **The slow ways are in `shop/<tool>/slow-ways.ts`.** A request asks for one by its name, as in `GET /customers?after=0&way=queries-in-a-loop`. The better way is the usual one of the task.
- **`scripts/shop/cases.ts` lists the cases:** which way, in which size, with which indexes, how far from the database and how often. To add one, write it there, and name its way and its size in `scripts/shop/results.ts`. The measurement, the counting of queries and the check all use this list.
- **A slow way has to give the right answer, too:** the same as the better way of `pg`. Without a limit it returns more, so that answer is compared with the one of `pg` without a limit.
- **A way that writes has to store the right rows.** The check compares them with those that the usual way of `pg` stores. It also refuses a payment, and expects that no order stays open, and that the stock and the cart are as before.
- **`relationJoins` of Prisma 7** runs only the cases of the latest orders, with each index.

### Single calls

In a request, the work of the web server hides what a call of the tool costs. So `pnpm shop:measure` also makes twelve kinds of call by themselves, without a server:

| Kind of call | What it does |
|---|---|
| Read 1, 50 or 5,000 customers | one by its id, or a list by id |
| Read 50 customers with their latest 3 orders | the same call as in the shop |
| Create, update, upsert or delete 1 product | each returns the product. Every second upsert finds one that the shop has |
| Create 100 products | one call for all of them |
| Add up the orders of 50 customers | the number of orders and their sum for each. Prisma 8 does it in one call with a sum inside `include`, and Prisma 7 in two calls |
| Read the latest order of each of 50 customers | Prisma 8 with `distinctOn` in the database. Prisma 7 loads all their orders and picks in the app |
| Take the next open order | the next free row, with a row lock. Prisma 7 needs raw SQL for it |

- **Each kind is measured one call at a time, and with ten always under way.** One at a time shows how long a call takes. With ten, they wait for each other, because they share the one core of the app and the two of PostgreSQL. So the duration is several times as long there, and shows what changes on a busy server, and not what a call costs. Also, Prisma 7 joins `findUnique` calls that start at the same moment into one query, so reading 1 customer takes it far less CPU time with ten under way.
- **Nothing is added to the distance to the database.** Each statement goes to PostgreSQL on the same machine and back.
- **`shop/caller.ts` lists the kinds** and makes the calls, in a process of its own for each tool and runtime. Calls that the shop has anyway come from its own files, and the others are in `shop/<tool>/single-calls.ts`. To add a kind, write it in `KINDS`, and name it in `SINGLE_CALLS` in `scripts/shop/results.ts`, in `scripts/shop/records.ts`, and with its file in `scripts/shop/steps.ts`.
- **They are checked and counted, too:** `pnpm shop:check` compares their answers and what they stored, and `pnpm shop:count` counts their queries.
- **The faster options aren't measured here.**

### Measure it

```bash
pnpm shop:measure            # by calculation, about 8 hours: 47 to 52 minutes for each tool on each runtime, and 16 to 17 for its faster option, without the second or so between two steps, and about 80 minutes for the memory and the new servers. A night also has the newest build of Prisma 8, and so takes about 10 hours 40 minutes
pnpm shop:measure --short    # short steps, fewer carts, and the faster options and slow queries only on Node: to try it out, and not for its numbers
pnpm shop:show <file>        # the tables of an earlier run
```

**The last tables say where the time of a request goes** when it is sent alone, 10 times per second. The mean response time has four parts:

| Part | What it is |
|---|---|
| Distance | the longest chain of statements, times the round trip to the database, as measured before and after the step. We add 1 ms. In a short run, it was 1.2 ms, because the smallest query also takes some time by itself, up to 0.3 ms, for the network's software, PostgreSQL and the program that measures it. For "My orders" with Prisma 7, it is a little too long in the young shop, because we take that of a customer who has orders. In the grown shop of a full run, nearly all have some by then, from the checkouts before |
| Database | the time that PostgreSQL reports for planning and running them |
| App | the CPU time of the server, which is the work of the tool, of the web server, and of JSON |
| The rest | what these three don't explain: in that run, about 0.8 ms for each request, such as for its way to the server and back. That was before each write of PostgreSQL's log took 1 ms. For a request that writes, this time is a part of the rest, too, because PostgreSQL doesn't count it as time of a statement. A small rest doesn't prove that nothing is missing, because the three are not exact. The rest can be less than zero, because the other parts also count work that no answer waits for, such as collecting garbage between two requests, and both of two queries that run at the same moment |

**One run can't rank the tools.** On our test machine, half of the maximum throughputs differed by up to 19% between two full runs, and one by 82%. Compare the medians of several runs.

It needs Linux with systemd and `tc`, four processor cores, and Docker or Podman. If nobody stays logged in while it runs, as at night, systemd needs `loginctl enable-linger`. With Docker, it asks for administrator rights, to delay the network of PostgreSQL's container. With Podman without such rights, it needs none: all that is measured then runs inside the network of PostgreSQL's container, which has no way out, because Podman would lead connections from outside through a program that slows them down. It builds two small programs of ours in containers, the one that sends the requests and the [library that slows PostgreSQL's log down](#the-write-ahead-log-takes-1-ms). So it downloads the images of Go and of GCC the first time.

One server after the other, in random order, goes through these steps, in the grown shop unless the table says otherwise:

| Step | What is sent | Seconds |
|---|---|---:|
| Warm-up | the whole traffic, as much as possible | 240 |
| Maximum | the whole traffic, with a round trip of 1 and then of 5 ms to the database. Then each request alone | 12 each |
| Traffic | the whole traffic at 100, 200 and 400 requests per second, as far as that is within 80% of the server's maximum, and at these 80% | 60 each |
| Little traffic | each request alone, 10 times per second, in the grown and in the young shop, all in random order. Before that, the whole traffic goes to the young shop for 10 seconds, which don't count | 30 each |
| Slow queries | each case of the [slow queries](#slow-queries) alone, in random order, but those that write after those that only read: 50 requests, 10 per second. Without the index on the customer and for the customers with 1,000 orders each, it is 1 per second, both ways and with every tool, because the slowest of them takes half a second. The moments are random, but at least half a second apart then, so that hardly any request waits for the one before. 100 products are loaded from a price list, and the sales of 30 days read, 5 times per second. 100 products are added 3 times per second, because in a loop each of them waits for PostgreSQL's log. The usual way of the five tasks that are there only for a pattern gets 250 requests | 5 to 50 |
| Payments beside product pages | 10 product pages per second, and meanwhile 10 or 50 checkouts with a payment per second, in both ways. The times of both stand in a table of their own | 30 each |
| Single calls | on a copy of the grown shop of their own, without a server: all [twelve kinds](#single-calls) in turn as a warm-up for 120 seconds, and then each in random order, one call at a time and with ten under way. Deleting a product and taking the next open order end after 5,000 calls in each way, creating 100 products after 1,000, and creating or upserting one after 100,000, if the seconds aren't over before. One at a time, calls that write wait for PostgreSQL's log, so only creating 100 products gets that far | 5 each |

**After all of them, three measurements follow,** for `pg`, both versions of Prisma and each build, in their usual way, on both runtimes:

| Measurement | How | Minutes |
|---|---|---:|
| New servers | each is started 20 times, in rounds, with its app bundled into one file by `bun build`. The time counts from the start of the runtime until the answer to the first product page is complete. All times are stored, and how many starts failed, if any did. An earlier round reads the files from the disk, and its times don't count | 5 |
| Exports | a new server sends the first 100,000 order items as lines of text, and waits while the connection is full. We store its memory before, after one product page, and the highest until the end. `pg` and Prisma 7 read all at once and page by page, 1,000 rows each. Prisma 8 also reads in a loop (`for await`), and in the same loop with its option `cursor` | 3 |
| Memory | the whole traffic for all servers at the same time, on one shop: 10 requests per second each for ten minutes, and then 100 for an hour. The memory of each process is read every 10 seconds. Node also says what its heap held right after each full garbage collection | 70 |

- **The hour shows a fast leak, and doesn't prove anything about days.** 1 KB that is lost in each request is about 350 MB after the hour. Compare the end of the second quarter with that of the last one, because a server first grows to its usual size. Between these two, it is about 175 MB.
- **All servers share one core in that hour,** so their response times aren't stored, and slow or failed requests don't count against a tool: the cause may be another server. Each server runs on, and the number of failed requests stands beside its memory. If fewer than half were answered, its memory says too little. The tool has failed then if the core was less than 90% busy and another server had at least half of its answers, because nothing but the server itself held it up. Otherwise the test has failed for it, because we can't tell. The results also say how busy the core was.
- **"Ran out of memory"** is a reason of its own. A server gets it if Linux ended it at its limit of 2 GB, or if V8 ended itself because its heap was full, which is smaller than these 2 GB.
- **"Stopped to leave memory for the others"** is another. All servers together may use 4.5 GB in that hour, so that they fit into a machine with 12 GB. At 90% of it, we stop the server that has grown most since its start, and the others go on. The tables show how much it used at the start and at the end, and after how many minutes it was stopped. That alone doesn't prove a leak.
- **Prisma 8 finds no contract signature in our database,** unlike in a real app, and writes a warning with its first query. In 21 starts each, that made no measurable difference: 431 ms without a signature and 435 with one on Node, and 396 and 397 on Bun.

The slow queries and the payments run on fresh copies of both shops, so that every tool meets the same orders, however many it has placed before. Each case first gets 5 seconds of its own that don't count. One that writes gets a number of requests instead, 100 to 500 by its size, and the payments 150, so that a fast tool doesn't store more rows than a slow one and then work in larger tables. An index that a case adds or drops is as before for the next one. Those with many queries, such as the loops and the lookups, also run with 5 ms to the database, with the larger size.

A faster option of a whole server goes through all but the step "Traffic". Another way to do a request is measured where that request is measured alone, on the same server. What the whole traffic doesn't send, the warm-up doesn't prepare either: these other ways, "All orders", "Order by tracking number", and a prepared query that the traffic leaves out. So each of them gets 5 seconds of its own in each shop, which don't count: in the grown shop directly before its maximum, and in the young shop before "Little traffic". The server opens the young shop only just before "Little traffic". Before all steps, another server of the same tool has [its queries counted](#count-the-queries), which takes some seconds.

- **Requests arrive at random moments and don't wait for slow answers,** as with real users, and an answer's time counts from the moment when its request was due. If a server stands still for 300 ms, a program that waited for it would send nothing meanwhile, and its numbers would hide the stop. Only for the maximum are there always 32 requests under way.
- **A server has one core and 2 GB of memory,** PostgreSQL has two cores, keeps its files in memory, but [waits 1 ms for each write of its write-ahead log](#the-write-ahead-log-takes-1-ms), and vacuums only before each step, so that no tool is slowed by the rows that it changed in earlier ones (`POSTGRES_SETTINGS` in `scripts/shop/postgres-settings.ts`), and what sends the requests has the fourth core. The round trip is 1 ms unless a step says otherwise.
- **What limited a maximum** stands beside it: the app, if its core was at least 95% busy; else the database, if its two cores were at least 85% busy; else the 10 connections, if all of them were in use in at least 90% of the moments at which we asked the server. Otherwise we don't know. If it wasn't the app, the tool can answer at least that many requests, and maybe more with another database or more connections. The server says how many of its connections are in use, at `GET /pool`. For that, `shop/pool.ts` wraps the `connect` of `pg`'s pool, for all tools alike.
- **A pause** is a period in which answers take over 30 ms longer than the median of the same request in the same step.
- **A tool that answers wrongly gets no figures** for that request, nor for the whole traffic. Each server is asked the questions of `pnpm shop:check` before and after its steps, in both shops, and once more in its other ways. A wrong answer in another way takes only the figures of that way. The ways of the slow queries are asked before and after their step.
- **A request fails** if its answer has another status than it should, or doesn't come within 10 seconds. While the load is on, the content isn't compared. If up to 1% of the requests of a step fail, their number stands beside the figures. Above that, the result of this step is that the tool failed. The state of the machine and the response times of the other requests are stored with it, to find the cause. A step in which nothing was sent, because of what happened in an earlier one, is marked as not measured. Before each step, we wait for up to a minute until the server has worked off all requests of the one before, in both shops. If it is still busy then, this step is marked as not measured, too, and until this server has finished once, the waits before the next steps last only 5 seconds. Before a copy of the database goes away, we wait for up to a minute in any case. A server that is still busy then is stopped: its figures stay, and what is left isn't measured. **The payments are an exception:** there, failed requests are what we want to see, so the figures stay and the number of failures stands beside them. An error of the measurement itself is marked as such, and says nothing about the tool.
- **"Sent late"** beside a response time means that the program that sends the requests was over 5 ms late with 5% of them. Its delay is part of the response time then.
- **The results** are in `.builds/shop-results`, one file for each run. `scripts/shop/results.ts` says what they hold. All response times are kept as counts for ranges of 1%, so that any percentile can be worked out later.
- **The young shop** is on the same server, below the path `/young`. So the same process answers for both shops, and only the data differ.
- **The requests and their shares of the traffic** are in `scripts/shop/traffic.ts`, and nowhere else.
- **`pnpm shop:test-measure`** shows that the numbers are true. It measures a server whose delay, stops, CPU time and leak are known, a known round trip, and how long PostgreSQL waits for its log, and counts queries that we planted. Run it when you change how something is measured.

#### The write-ahead log takes 1 ms

**A commit in PostgreSQL waits until its write-ahead log (WAL) is on disk, and we make each such write take at least 1 ms,** in everything that `pnpm shop:measure` times. Our database is in memory, so without this, a commit would hardly wait, while the databases of users wait for a disk. 1 ms is about what one small write takes on Amazon's standard network disk. [The architecture](projects/benchmarks-page/architecture.md#what-a-disk-and-encryption-change) has the sources. What only reads doesn't wait.

**A small library of ours does it,** `scripts/shop/wal-delay/wal-delay.c`. Linux loads it into PostgreSQL before the usual libraries, and then no call of `fdatasync`, with which PostgreSQL waits until the log is on disk, returns earlier. As on a disk, commits that arrive during a write wait for it and then share the next one, so a commit can take about 2 ms when many arrive at once. PostgreSQL's own setting `commit_delay` would let them share the write that is being waited for, and so about twice as many would get through.

`pnpm shop:measure` builds the library by itself. These commands build it and check it by hand, on any computer with Docker, or with Podman if you write `podman` instead:

```bash
mkdir -p .builds
docker run --rm --network none --volume "$PWD/scripts/shop/wal-delay:/source:ro" --volume "$PWD/.builds:/output" \
  docker.io/library/gcc:14-trixie gcc -O2 -Wall -Wextra -shared -fPIC -o /output/wal-delay.so /source/wal-delay.c
docker run --rm --volume "$PWD/.builds/wal-delay.so:/wal-delay.so:ro" --env LD_PRELOAD=/wal-delay.so --env MIN_WAL_WRITE_US=1000 \
  docker.io/library/postgres:18.7 pg_test_fsync --secs-per-test 1
```

The line `fdatasync` has to show about 1,070 µs for each operation. The other ways to write don't change, because PostgreSQL doesn't use them here for its log. If Linux can't load the library, the first line says "cannot be preloaded", and why. To check the file that a run used, give the second command its path, which the message of the run names, instead of `$PWD/.builds/wal-delay.so`.

**A run stops before it measures anything if PostgreSQL doesn't wait as it should.** It times 200 small commits, one after the other, and takes their median:

- **Below 1 ms,** the library has no effect, and the run stops at once. Without it, such a commit took 0.04 ms in a trial.
- **Above 2 ms,** it tries again after 30 seconds, and stops if the median is too long three times in a row. So a disturbance of the machine for some seconds doesn't stop a night.

The results store this median and the 1 ms (`measuredCommitMs` and `minWalWriteMs`). Nights with another length, or without any, never go into the same median. If we change the length, the engine of the containers or the network, no verdict from the nights before is shown any more.

### Its nights

**A machine can measure the shop every night, and the branch `shop-nights` then shows the last night,** with links to the data of all. It is a trial that shows how much the results vary, and not a comparison to cite. Everything is in `scripts/shop/nights`:

- **`set-up.sh`** sets up an Ubuntu machine that measures what is on the branch `performance-site` every night, with the last release of Prisma 8 and its newest unreleased build. A build that can't be installed gets no figures, and the others are measured all the same.
- **Nothing that is installed or measured in a night runs as root,** because it runs the newest builds of many packages. All of it belongs to a user without sudo and without Docker: installing, the servers, and PostgreSQL in Podman. While it measures, this user has no internet.
- **`publish.ts`** runs on another machine. It has to be started there every morning, when the night has ended: with the time for installing, a night takes up to 14 hours from 21:00 UTC before systemd ends it, and by calculation about 10 hours 40 minutes. It fetches the new results, writes the page, and pushes both to the branch `shop-nights`. The machine that measures runs many packages by others, so it has no key and can't publish. This script needs none of the repository's packages, so none has to be installed where it runs.
- **Nothing that this machine sends is published as it came,** because one of these packages could have changed it. `reader.ts` builds the results anew from the fields, names and forms that it knows, and refuses a file with anything else. So a new field of the results needs a line there, without which the code doesn't compile. A release with another form of version, such as `8.2.0-beta.1`, is refused, too, until `reader.ts` knows it.
- **After a merge that adds a field or a name, the next night is refused until `publish.ts` has the same code.** The machine that measures fetches the newest code before every night, and the one that publishes doesn't. An issue then says that the results were refused. They stay on the machine that measures, and are published after the update.
- **A few texts in the published data are by others:** error messages, SQL, and the names of the processor, the system and the packages. They have a limited length, and none of them is on the page or in an issue.
- **Two things can't be prevented by any check:** numbers that are false but plausible, and nights that are refused because something on that machine spoils their files on purpose.
- **An issue with the label `shop-nights`** says when a night is missing, ended early, or has answers that were wrong. It closes by itself.

### Answers from its nights

**One command answers one question from several nights,** such as how long a checkout takes with each tool:

```bash
git fetch origin shop-nights && git worktree add .builds/nights origin/shop-nights
pnpm shop:answer .builds/nights/results /orm/checkout/postgresql/newest/node/alone
```

It writes the answer as JSON and as Markdown, below `.builds/shop-answers`. An address names a page, the database, a night or `newest`, the runtime, and a view such as `alone`, `traffic-400` or `way-fewer-calls`, which shows one way beside the main one. `/` is all requests at a glance, and `/orm/under-load` the whole traffic. An address that doesn't exist is refused, with those that do. Until the nights count, every answer says that it isn't to be cited.

- **`scripts/shop/verdicts.ts` has the rules for a median and a verdict:** which seven nights count, when a tool fails at a load, and from which difference on one counts as faster. Those for a change over time and for withdrawn results are still missing. Whatever shows results takes them from there. To change a limit, add one with its first night to `LIMITS`, and leave the old one, because answers for earlier nights still name it. [results.md](projects/benchmarks-page/results.md#when-a-tool-counts-as-faster-or-slower) explains them.
- **`scripts/shop/site/written.ts` has what a person wrote:** the description of each task, and for three of them the cause of a difference and what to write instead.
- **The code in an answer is that of the newest night,** cut out of its commit. A commit that isn't in the history of your checkout isn't used, so fetch all of it.
- **No text by others is in an answer.** To show the SQL of a release, read each text and put a copy into `scripts/shop/site/read-sql/<id>.sql`, exactly as it was sent. Only then does a cause count as confirmed, and only as long as the main ways of both versions of Prisma send exactly the SQL by which it was judged.
- **Only the date of an unreleased build comes from the network,** from GitHub. Without it, the answer leaves it out.
- **The tests make their nights** from a part of the one of 1 January 2027, `scripts/shop/site/real-night.json.gz`.
