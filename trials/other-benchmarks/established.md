# What established benchmarks measure, and why

Read on 30 December 2026, mostly in the repositories, specifications and discussions themselves. "We infer" marks our own conclusions. Benchmarks that users posted since Prisma 8 are covered elsewhere.

## Overall picture

**Each question has its usual measure.**

| Question | Usual measure and scenario | Used by |
| --- | --- | --- |
| How much does the library add to one call? | Time or CPU per call, one after another, minus the same work on the raw driver | ts-orm-benchmark, Prisma 2024 (without a raw driver) |
| How much can a server carry, and how does it respond on the way there? | Requests per second and p95 or p99 latency while load rises to saturation, from a second machine | Drizzle, TechEmpower, YCSB |
| How much business gets done while users don't wait too long? | Throughput of a fixed transaction mix that counts only if 90th percentile limits are kept | TPC-C |
| What makes an app slow? | Real apps, profiled with growing data, before and after a fix | Yang et al. 2018 |
| Did a change make it slower? | The same tests on every commit or night, judged against past noise | rustc-perf, Vitess |

**Gaps in the ORM benchmarks.** We infer these from the workloads we read:

- The best-known load test only reads. In [Drizzle's request mix](https://github.com/drizzle-team/drizzle-benchmarks/blob/main/bench/requests.ts), about 95% of requests fetch one record by id, some with related records, and the rest are lists.
- None that we read shows what a common mistake costs. The evidence that mistakes matter comes from research: in 12 Rails apps, [fixing 64 problems](https://hyperloop-rails.github.io/220-HowNotStructure.pdf) gave a median speedup of 2 times, mostly with fewer than five changed lines.
- Distance to the database is rarely a condition. IMDBench is the exception, with a simulated 1 ms.

**Where the respected ones agree on method:**

1. *A stated purpose and stated limits.* TPC-C says that its results depend on "how closely TPC-C approximates the customer application" and advises against extrapolating. ClickBench and ts-orm-benchmark list what they don't cover.
2. *Idiomatic code, and a label for what isn't.* js-framework-benchmark asks "Please don't over-optimize" and marks shortcuts with public notes. ClickBench separates tuned results. TPC-C forbids "benchmark specials".
3. *Checked answers.* js-framework-benchmark and TechEmpower validate output automatically. [Raasveldt et al.](https://pdet.github.io/assets/papers/benchmarking.pdf) put "Verify results" on their checklist.
4. *A floor or ceiling to compare with:* vanilla JavaScript, raw SQL or the raw driver.
5. *Everything needed to repeat it is public,* and the people who know each tool may correct its code.
6. *Warm-up, repetition and visible spread.*

They disagree on combining results. ClickBench, IMDBench, Speedometer and js-framework-benchmark use a geometric mean, while Raasveldt et al. cite work that warns of its misleading use. They also disagree on tuning: the Drizzle team wants to show ["fully optimized usage"](https://github.com/drizzle-team/drizzle-benchmarks/issues/8), others the default.

**What helps readers judge their own case.** We infer this from the presentations; we found no study of readers.

- ClickBench lets readers leave out queries that don't concern them, recalculates the score, and explains [how to read it](https://benchmark.clickhouse.com/guide/) with a worked example.
- Drizzle plays latency, throughput and CPU over a rising load, so that one sees where each server saturates. A single headline number hides that: see the dispute below.
- ts-orm-benchmark shows the added time beside the total, gives entries the same rank when their confidence intervals overlap, and prints the code that ran.
- TPC-C and Speedometer name a scenario people know, such as an order or a to-do list.

**When vendors measured their own product:**

- *Drizzle against Prisma, 2024.* Prisma [traced most of the gap](https://github.com/drizzle-team/drizzle-benchmarks/pull/5) to two search queries using a slow preview feature, and proposed raw SQL for them. Drizzle declined, because its test compares ORM APIs, but later removed both queries. Prisma still couldn't reproduce the claimed "10x lower latency". Drizzle explained that Prisma saturated the machine earlier, at about 2,200 to 2,400 requests per second against 8,500. Both observations can be true, at different loads.
- *Prisma against Drizzle and TypeORM, 2024.* Readers asked for [a raw SQL baseline](https://news.ycombinator.com/item?id=42302967), the data size and an explanation for an implausible 1,300 ms, and for [load instead of queries one by one](https://news.ycombinator.com/item?id=42118436). Prisma answered, but a Drizzle contributor's [indexes and warm-up](https://github.com/prisma/orm-benchmarks/pull/3), welcomed in 2024, are still unmerged.
- *Prisma 8, 2026.* Prisma used a fork of Drizzle's suite, because "the methodology comes from outside Prisma rather than from us". [The page](https://benchmarks.prisma.io) compares prepared queries in Prisma 8 with plain calls in Prisma 7. An [independent test](https://news.sulat.com/2026/12/24/prisma-orm-8/) found plain calls slower in Prisma 8.
- *PlanetScale, 2025.* It gave some competitors twice its CPUs and asked for corrections. [Xata](https://xata.io/blog/reaction-to-the-planetscale-postgresql-benchmarks) thanked it for sending raw results, but missed a repository with them and tested again. [Neon](https://neon.com/blog/separation-of-storage-and-compute-perf) said the test wasn't representative, and showed its own configuration.
- *Vercel's Turbopack, 2022.* The claim to be 10 times faster than Vite rested partly on 15 ms shown as 0.01 s; the unrounded numbers were nearer to 6 times. Vite's author found it, and Vercel [corrected the figure](https://news.ycombinator.com/item?id=33415371).
- *Databricks, 2021.* Its own TPC-DS record was audited. The comparison with Snowflake wasn't, and [that is what was disputed](https://www.databricks.com/blog/2021/11/15/snowflake-claims-similar-price-performance-to-databricks-but-not-so-fast.html).
- *Cloudflare, 2025.* After somebody else's test showed it slower, it [published its own faults](https://blog.cloudflare.com/unpacking-cloudflare-workers-cpu-performance-benchmarks), fixed them, and sent corrections to the test's author.

We infer that a vendor's benchmark holds up when outsiders can rerun it, competitors can correct their part, and the vendor publishes what is unflattering. It loses trust through one large ratio without the conditions behind it, unequal ways of using the tools, and accepted corrections that are never applied.

## The benchmarks

### With Prisma, or on ORMs

| Benchmark | What, on which data, under which conditions | Fairness, frequency, presentation | Why, in its words | Trust and criticism |
| --- | --- | --- | --- | --- |
| [Drizzle](https://github.com/drizzle-team/drizzle-benchmarks), active | HTTP server with a shop's data, about 370,000 rows. 300 to 4,800 users on a second machine; server and PostgreSQL share a 4-core one. Requests per second, latency, CPU. Prisma 7 and 8, Kysely, Go | Drizzle writes all code. Irregular runs; [animated charts](https://orm.drizzle.team/benchmarks) by configuration, no history | "meaningful for businesses and developers"; "Take them with a grain of salt" | Setup documented in great detail. Criticised for the search queries and [uneven tuning](https://github.com/drizzle-team/drizzle-benchmarks/issues/8). Its older [Northwind suite](https://github.com/drizzle-team/drizzle-northwind-benchmarks-pg) timed single queries for seven libraries |
| [Prisma 2024](https://github.com/prisma/orm-benchmarks) | 14 queries, 500 times each, one after another; 1,000 records per table (10,000 orders); EC2 to RDS, Supabase and Neon in the same region. Median latency | Prisma writes all code. Rerun by hand | ["fair and neutral setup"](https://www.prisma.io/blog/performance-benchmarks-comparing-query-latency-across-typescript-orms-and-databases) | Public code and raw data. Criticised as above; it said itself that it added no indexes |
| [IMDBench](https://github.com/geldata/imdbench) by EdgeDB, now Gel; last change 2025 | Three queries: insert with relations, deep fetch, fetch with an average. 25,000 movies, 500,000 reviews, 1 ms simulated latency. Throughput and latency. Prisma, TypeORM, Sequelize, Django, SQLAlchemy, raw SQL | Vendor's code, improved by others: [SQLAlchemy's author](https://github.com/geldata/imdbench/pull/46) updated their part. Mean of three queries, then each one | Other benchmarks' queries are too "simplistic" | Reused by others, such as the author of Postgres.js. EdgeDB isn't an ORM, but is compared with them |
| [ts-orm-benchmark](https://github.com/rogerpadilla/ts-orm-benchmark) by UQL's author, December 2026 | Seven steps on one connection to a local PostgreSQL; time above the raw driver, memory, type safety. Includes Prisma 8 | One author; rows checked every round; intervals and versions shown | "what you read is the ORM's cost and not Postgres'" | Says "I wrote UQL, so read the tables rather than my summary". Little known yet; UQL ranks first |
| [TechEmpower](https://github.com/TechEmpower/FrameworkBenchmarks), 2013 to [March 2026](https://github.com/TechEmpower/FrameworkBenchmarks/issues/10932) | Seven tests of web frameworks, among them one row, 1 to 20 queries, updates, and a rendered list. 16 to 512 connections, separate machines | Communities write the code by a [specification](https://github.com/TechEmpower/FrameworkBenchmarks/wiki/Project-Information-Framework-Tests-Overview); ORM or raw, realistic or stripped. More than 20 rounds | A baseline from which a real app ["can only get worse"](https://www.techempower.com/blog/2013/03/28/frameworks-round-1/) | Breadth and open contributions. Criticised for entries [written for the test](https://dusted.codes/how-fast-is-really-aspnet-core). **No Prisma entry** in the final repository; Sequelize, TypeORM and Kysely appear |
| [2019-era TypeScript comparison](https://github.com/emanuelcasco/typescript-orm-benchmark), last change 2023 | Express app with orders and items: Sequelize, Knex, TypeORM, Objection, no Prisma | One author, one-time | To give "an objective vision" | IMDBench calls its queries too simple |
| Papers: [Zhadko-Bazilevych 2025](https://ph.pollub.pl/index.php/jcsi/article/download/7951/5289/39325), [Yang et al. 2018](https://hyperloop-rails.github.io/220-HowNotStructure.pdf) | 2025: nine shop endpoints, millions of rows, singly and 50 in parallel, on a laptop. 2018: 12 Rails apps with 200 to 20,000 records | 2025: Prisma was slower in many single queries and best in parallel, so load changed the order. 2018: nine anti-patterns | 2018: no "systematic study" of these mistakes existed | 2025: one laptop, and Prisma's version isn't clear to us. 2018: problems confirmed by the apps' developers |

### Respected for their method

| Benchmark | Workload and conditions | Fairness, frequency, presentation | Why, in its words | Trust and criticism |
| --- | --- | --- | --- | --- |
| [TPC-C](https://www.tpc.org/tpc_documents_current_versions/pdf/tpc-c_v5.11.0.pdf), [TPC-E](https://www.tpc.org/tpc_documents_current_versions/pdf/tpc-e_v1.14.0.pdf) | Orders in warehouses; a brokerage. TPC-C fixes five transaction types, users' typing and thinking time, uneven access, and limits at the 90th percentile | Independent, certified auditor; full disclosure; price per throughput | "relevant, objective performance data" | Audit. Neon and Xata object to simplified versions, and Xata calls TPC-C "not representative of most workloads in production today" |
| [YCSB](https://github.com/brianfrankcooper/YCSB) | Simple reads, writes and scans in named mixes, each [with an example app](https://github.com/brianfrankcooper/YCSB/blob/master/workloads/workloada). Latency at rising throughput | Anyone runs it; no official results | "lack of apples-to-apples performance comparisons" | Easy to extend. [Criticised](https://www.researchgate.net/publication/281442456_Realistic_Request_Arrival_Generation_In_Storage_Benchmarks) for steady arrival of requests |
| [ClickBench](https://github.com/ClickHouse/ClickBench) by ClickHouse | 43 analytical queries on 100 million rows from real, anonymised traffic; first and repeated runs | Corrections by pull request; new random queries expose tuning for the test; dated results are kept | "Reproducibility", "Realism"; "All Benchmarks Are ~~Bastards~~ Liars" | Open to competitors, frank limits. One flat table, main test without concurrency |
| [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark) | Nine operations on a table of 1,000 or 10,000 rows, memory, size | Authors submit, one maintainer runs all 186; results for roughly each Chrome release | "most useful if you apply an idiomatic style" | Notes on shortcuts, and rules that tighten: non-keyed entries were dropped in 2026 |
| [Speedometer](https://github.com/WebKit/Speedometer) | User journeys in small apps, frameworks chosen by [usage data](https://webkit.org/blog/15131/speedometer-3-0-the-best-way-yet-to-measure-browser-performance/) | Changes need [two of three browser projects](https://github.com/WebKit/Speedometer/blob/main/Governance.md), major ones all | "actual users should benefit" when a score improves | Competitors govern it together |
| [PlanetScale](https://planetscale.com/benchmarks) | Round trips, a TPC-C-like load on 500 GB, read-only queries; same region | Vendor runs all; default settings; price beside speed; page shows no date | "no single benchmark can capture" every database | See above |
| [rustc-perf](https://github.com/rust-lang/rustc-perf), [Vitess](https://github.com/vitessio/arewefastyet) | Compiler runs for each merged change; small and TPC-C-like tests of Vitess, daily | Public charts over time; rustc-perf calls a change significant only if it is an [outlier against history](https://github.com/rust-lang/rustc-perf/blob/master/docs/comparison-analysis.md) | rustc-perf: "whether a pull request has introduced performance regressions or improvements" | Built for their own teams, and open |

## What we couldn't reach

- **Known from search extracts only:** the YCSB paper and its criticism, and Snowflake's reply to Databricks. A 2025 paper comparing [Prisma with raw SQL](https://www.sciencedirect.com/science/article/pii/S187705092502722X) was closed to us and isn't used, and neither is a Swedish thesis on Prisma and Sequelize.
- **Not visible to our tools:** the numbers in Drizzle's animated charts, TechEmpower's results site, and posts on X, where part of the 2024 dispute took place.
- **Not found:** benchmarks published by MikroORM, TypeORM, Sequelize, Kysely or Objection themselves. We tried a few likely places and one search, so they may exist.
