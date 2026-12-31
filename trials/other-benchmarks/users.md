# What users and independent authors measure when they benchmark Prisma

Researched on 30 December 2026 from public sources. We read code and text but ran nothing, so every result is the author's. Sentences that begin with "Our reading" are our inference. Benchmarks by vendors and academics are covered separately.

## Overall picture

We found 14 authors who measured Prisma 8, seven of them on the released 8.0.1. The rest used release candidates or didn't name the exact version.

**Questions that come up again and again**

1. **Is the new version slower for my app, and should I upgrade?** This is by far the most common one. "Does anyone have any insight or additional benchmarks to back this claim up before I commit to Prisma 8 since its a massive migration effort?" ([Rykuno](https://github.com/prisma/orm/issues/28845#issuecomment-5454259697)).
2. **Why don't I see the gain that Prisma announced?** It was asked about "3x faster" in Prisma 7 ([#28794](https://github.com/prisma/orm/issues/28794), 46 reactions), and about "90% of raw pg" and "42% more requests" in Prisma 8.
3. **Is it my way of using it?** ikbenignace, who had measured plain calls, added prepared ones to see whether the result was "caused by using Prisma 8 the wrong way".
4. **Prisma or Drizzle?** Most blog posts ask this, usually without a load test.
5. **What does it cost on serverless?** Start time, processor time and memory, on Lambda, Vercel and Cloudflare Workers ([#28082](https://github.com/prisma/orm/issues/28082)).

**What they find.** With plain ORM calls, Prisma 8 is mostly slower than Prisma 7, typically by 20 to 60% in requests per second. There are exceptions, such as bulk inserts in two benchmarks and one of rhyek's two company queries. Prepared queries help most when a request sends many small queries, and little on lists: in Sulat's test, prepared ORM calls overtook Prisma 7 on an order with its items, but not on one row or on 50. Two teams that tried them in their own app disagree: one [saved about 4% per query](https://github.com/prisma/orm/issues/31736), and the other [halved the time of a page's 61 reads](https://github.com/zoonk/zoonk/pull/4872), though it also removed round trips.

**What they measure** (of the 14): tail latency 8, memory 8, requests per second 7, processor time 5, start time 4, queries sent 3, bundle or install size 3, speed of type checking 1. Six include the raw driver. The usual scenarios are one row by key, a list of 20 to 200 rows, a parent with its children, and one insert. Rarer are pagination, N+1 loops, transactions and search. Most use a small blog or shop with 1,000 to 100,000 rows, and those that apply load mostly use about 50 connections.

**What people ask for and hardly anybody measures**

- **A database that isn't on the same machine.** Only Zoonk (Vercel and Neon) and Joist (2 ms added) say that they do. Many others note that a network would shrink the gap, without testing it. Our reading: that isn't true of extra queries, which cost more over a network.
- **What load a server can take before it slows,** and how it feels below that. Most tests run flat out. ikbenignace also measures at a fixed rate.
- **Real apps.** Zoonk, chuanghiduoc and [brianfromm](https://github.com/prisma/orm/issues/28845#issuecomment-6361064227) measured theirs. KilianB asked Prisma for "an honest updated version of the benchmarks" and "What kind of queries and requests suffer decreased performances?", for an app with [small lookups, nested reads, upserts and nested inserts](https://github.com/prisma/orm/issues/28845).
- **Large schemas.** Start time and memory [grow with the number of models](https://github.com/prisma/orm/issues/30645), but the benchmarks have two to ten.
- **Edge runtimes, connection poolers such as PgBouncer, and databases other than PostgreSQL** with Prisma 8. We found no results.

**What can lead to a misleading result,** and what we take from it for our own tests

- **An endpoint that fails can look fast.** zaxovaiko found that one endpoint, which had seemed 28 times faster with Drizzle, returned an error on every request: "I had measured how quickly it fails". They published [the correction](https://dyvertex.com/blog/prisma-vs-typeorm-vs-drizzle-deep-dive), and compares all answers before he measures since then.
- **Different ways of writing the query, not said beside the number.** Prepared against plain calls is the main reason why published Prisma 8 results contradict each other.
- **One ratio doesn't hold for every request.** ikbenignace explains how 87% and 47% of raw `pg` can both be true: their own request sends nine queries, Prisma's benchmark one, and the rest of the request costs a different amount.
- **Unequal processors.** Prisma 6 used several cores and Prisma 7 one. With [1.2 cores for each](https://github.com/prisma/orm/issues/28845), Prisma 7 came out ahead in throughput, without a limit far behind. A maintainer called the unlimited test "not an apples-to-apples comparison". A user replied: "As a user I do not care what an ORM is doing once I handed over the request to the library".
- **Unequal work or drivers:** one tool returns the changed row and another doesn't, or each uses its own driver ([Arbor's review](https://github.com/forestfuture/arbor/issues/941) of vendor benchmarks).
- **Results larger than most apps read.** "in reality we will always fetch max 40 records in 95% of use cases" ([nkovacic](https://github.com/prisma/orm/issues/28794), on tests with large results).

**What readers find convincing.** There is little direct evidence, because most of these posts have no comments. In the issues, people trust code that they can run: MikaelEdebro's was rerun by others, on other machines and for later releases, and Prisma confirmed it. Bare numbers were met with a request for the code. Our reading: a claim that readers couldn't reproduce did lasting harm. "I've lost faith in Prisma team" ([imoby](https://github.com/prisma/orm/issues/28845)) came four months after that issue was opened.

## The benchmarks

P6, P7 and P8 are Prisma versions, "plain" are ordinary ORM calls, and req/s is requests per second. All use PostgreSQL. Unless noted, the database is on the same machine.

### With Prisma 8

| Who, when, versions | What and how | Result | Why, in their words | What to know when reading it |
|---|---|---|---|---|
| [Sulat](https://news.sulat.com/2026/12/24/prisma-orm-8/) (JP Caparas), 24 Dec; 8.0.1, 7.10.1, Drizzle, pg | HTTP, 50 connections, 1 core: one row, 50 rows, order with items; plain, prepared, SQL builder. Memory, bundle | Order: P8 plain 2,228 req/s, P7 2,859, P8 prepared 4,409, pg 12,798. Memory 330 MB against 240 | "I measured both styles" | Shows plain and prepared calls side by side. Median of five rounds, three reads |
| [ikbenignace](https://github.com/ikbenignace/node-vs-rust-api-bench), Nov–Dec; rc.25, 7.10.1, pg, Rust | A company register with 34 million rows, NestJS, 9 queries per request. Maximum and fixed rate, p50/p99, processor, memory; plain, prepared, SQL builder | req/s on 27 Nov: P8 plain 750, P7 1,242, P8 prepared 1,352, pg 3,619. On 1 Dec: P7 1,239, P8 prepared 1,380, P8 SQL builder 1,685, pg 3,576 | Does Node against Rust "hold for a real company-register API"? P8 came in after a comment from its team | Checks that all answers are identical, gives each part its own cores, and explains why published results differ. Measures a release candidate, and reads |
| [zaxovaiko](https://github.com/zaxovaiko/prisma-typeorm-drizzle-benchmark), 26 Dec; 8.0.1, 7.10.1, TypeORM, Drizzle | 12 NestJS endpoints, 1 core each, 20–500 users; p95, req/s, memory; mostly plain | P8's p95 is 1.4–2.5 times P7's in 7 of 12, but bulk insert is 2.5 times faster. In req/s, three levels of related records are 3.9 times as fast on P8 (144 against 37), and simple reads and lists reach 41 to 64% of P7 | "with everything actually equal, which ORM is faster, by how much, and why" | All answers are compared, since the author's own correction. The servers run at their limit |
| [Zoonk](https://github.com/zoonk/zoonk/pull/4906), 24 Dec; P7, P8, Drizzle 1.0 rc | Its learning app on Vercel and Neon, 942 reads and 5 kinds of save: server time, new server, processor, memory, type checking; [74 reads prepared](https://github.com/zoonk/zoonk/pull/4872) | Read: P7 59 ms, P8 60, Drizzle 48. New server 2.11, 2.30, 1.75 s. Types: P8 needs 1.7 times the instantiations of P7 | "rewriting them for Prisma 8 would make new servers answer more slowly" | A real app on its real hosts, with little load. We found no link to the code of the measurement |
| [chuanghiduoc](https://github.com/chuanghiduoc/nestjs-fastify-nx/pull/351), 27 Dec; 8.0.1, 7.10.1 | NestJS app template, 6 routes, 50 connections; plain | About 23% fewer req/s | When to upgrade ([#31736](https://github.com/prisma/orm/issues/31736)) | Both versions on the same Node version. Gives requests per second, without latency or spread |
| [Fullstack School](https://github.com/fullstack-school/drizzle-vs-prisma), 26 Dec; 8.0.1, 7.10.1, Drizzle | Orders API written 12 times by an AI agent. SQL statements, start, install size, one request at a time | 10-product order: Drizzle 8 statements, P8 17, P7 20. Bundled start 120, 439, 230 ms | What an agent writes with each ORM | The query counts are those of code as an agent writes it, and not the fewest possible. One request at a time |
| [Joist](https://github.com/joist-orm/joist-benchmarks), 28 Dec; 8.0.1, 7.10.1, 6.19.3, pg and others | Bulk create, tree load, loops; 2 ms delay added; time and queries sent | Load 100 authors' books in a loop: P8 42 ms and 101 queries, P7 12 ms and 3. Largest bulk create: P8 208 ms, P7 704 | Zero delay "would not match production" | By the author of Joist, one of the tools compared, who says that it "hasn't been audited". 10 runs, one at a time |
| [ts-orm-benchmark](https://github.com/rogerpadilla/ts-orm-benchmark), 23 Dec; 8.0.1, five others, pg | Seven steps on one connection; time added to the driver, memory allocated, mistakes caught by types | P8 adds 1,057 µs, Drizzle 318; allocates the most; catches 12 of 12 query mistakes | "What a TypeScript ORM costs you on one real PostgreSQL round trip" | Gives intervals. By the author of UQL, one of the tools compared |
| [marcosrjjunior](https://github.com/marcosrjjunior/postgres-sql-benchmarks), 29 Dec; 8.0.1, pg, five others | 20 tasks on ticket data, one after the other, on Bun; plain, no prepared | One row by key 1.9 times pg's time, export of 50,000 rows 4.6 times | Not stated | One pass, so it shows no spread. The author says that some tasks do different work |
| [fabwaseem](https://fabwaseem.com/blog/drizzle-vs-prisma), Oct; rc.18, 7.10.1, Drizzle 0.45 and 1.0 rc | Four calls in a loop; start, bundle, memory; plain | One row: P8 0.195 ms, P7 0.150. Deep page: 8.06 against 0.75. Bundled start 370 against 100 ms | Which to choose while both have new majors | Shows what a deep offset with relations can cost. One call after the other. We found no link to the code |
| [savan2508](https://github.com/savan2508/Prisma-vs-drizzle), Oct; rc.14, Drizzle rc | 39 tasks on Bun, including JSON, search and transactions; processor time, percentiles | Drizzle 1.8 times faster, 1.6 with the same driver; ties where PostgreSQL does the work | Not stated | Separates the driver's time from the ORM's. What is published so far is a short trial |
| [rickylabs](https://github.com/prisma/orm/issues/31351), 3 Dec; rc.27–28, P7, pg | Reads at 16 connections; processor profiles, memory; plain and prepared | Up to 6.9 times slower than pg, prepared 1.8–3.3. In a container 2.4–3.3 times fewer reads than P7 | Reports the overhead as a bug | 4 s for each test, in one process. The container test isn't published |
| [rhyek](https://github.com/prisma/orm/issues/28845#issuecomment-5427652971), Aug; P6, P7, P8, Drizzle | Two complex company queries; req/s, p50/p99, event loop, cores | 38, 69, 24, 131 req/s on one; 154, 90, 105, 275 on the other | "might be useful regardless" | Real queries of a company. The code and the exact versions aren't given |
| [Rykuno](https://github.com/prisma/orm/issues/28845#issuecomment-5454259697), Aug; P7, P8 | Their run of the vendor benchmark | p95 160 ms on P7, 334 on P8 | To decide on migrating | The author of Prisma's benchmark got the opposite result, and asked for the code |

Also: [turbine-orm](https://github.com/zvndev/turbine-orm/tree/HEAD/benchmarks/prisma8-candidate) and [Arbor](https://github.com/forestfuture/arbor/issues/941) have prepared benchmarks with Prisma 8 but no results yet.

### With Prisma 7 and older

| Who, when, versions | What and how | Result | What to know when reading it |
|---|---|---|---|
| [MikaelEdebro](https://github.com/MikaelEdebro/prisma7-benchmarks), Dec 2025–Feb 2026; P6, 7.0–7.4. The one people cite most | NestJS, k6, 50 users, 100 posts with comments; average, p95 | 7.0: 57% more reads on P6. 7.4: nearly equal, relations 23–32% slower | Others reran it and got similar results. The number of processor cores wasn't limited, which favours Prisma 6 |
| [brianfromm](https://github.com/prisma/orm/issues/28845#issuecomment-6361064227), Oct; 6.19.3, 7.10.1 | Routes of their app on a copy of production; p50, p95, processor | P7 faster one at a time (20.8 to 4.7 ms), 1.4 times slower at 20 at once | A real app, and the author says where the results end |
| [node-orms-bench](https://github.com/aurora-algorithm/node-orms-bench), Nov; 7.10.1, four others | Express, 1 core, five runs, includes N+1 and P7's `join` option | User with posts: pg 7,709 req/s, P7 1,790, with `join` 3,111 | Answers are checked, and each tool is written as its documentation shows |
| [WahyuPratama222](https://github.com/WahyuPratama222/nestjs-orm-benchmark) (Indonesian), Nov; P6, three others | NestJS, 4 operations, 10–100 users, 480 samples; p95 | Join at 10 users: P6 37 ms, others 7–8. Inserts equal | 480 samples. Measures Prisma 6 |
| [ORMLab](https://ormlab.dev/blog/prisma-vs-drizzle-2026-performance-benchmark), Apr; 6.4.1, Drizzle | AWS, database on another machine; throughput, Lambda start | One list 6,760 against 9,180 req/s; start 612 against 48 ms | The database ran on another machine. We didn't find the benchmark's code in the linked repository, or how the start time was measured |
| [#29011](https://github.com/prisma/orm/issues/29011), Jan; P6, P7 | Type checking of one large project | 2.6 times the instantiations, 32% more memory | One project |

## What this search couldn't reach

- **X and Reddit** refused access, so posts there aren't covered, and neither are the replies to the launch post on X. We found nothing on YouTube, LinkedIn or Medium, but searched them only through a general search engine.
- **Other languages:** a few searches in Japanese and Chinese, and one mixed search in others, gave no measurements of Prisma 8.
- **GitHub** is covered best, but its search handles "Prisma 8" badly, so migrations like Zoonk's, with measurements inside a pull request, are probably missing.
- **Blog posts** were read through a tool that summarises pages. We checked the quotes and main figures from dyvertex, Sulat, fabwaseem and ORMLab against the pages afterwards. Check any other before using it elsewhere.
- Our guess is that we have most benchmarks on GitHub and fewer than half of the discussion.
