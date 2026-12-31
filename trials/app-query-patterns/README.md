# What real Prisma apps do: queries, conditions and mistakes

Researched on 30 December 2026. "Counted" is our own count of source code, "published" is somebody else's figure, "guess" is neither.

## How we counted

We took 19 open-source apps with at least 5,000 GitHub stars that use Prisma Client on a SQL database and changed in 2026. We picked them from apps we knew of, so it isn't a random sample. The commits we read: [cal.diy](https://github.com/calcom/cal.diy/tree/f54cedca20) (the former cal.com repository), [dub](https://github.com/dubinc/dub.link/tree/583cebf4b4), [documenso](https://github.com/documenso/documenso/tree/1af8027891), [formbricks](https://github.com/formbricks/formbricks/tree/f7d0102b77), [langfuse](https://github.com/langfuse/langfuse/tree/d0a9c7210d), [trigger.dev](https://github.com/triggerdotdev/trigger.dev/tree/33ff850594), [civitai](https://github.com/civitai/civitai/tree/e992f35166), [papermark](https://github.com/papermark/papermark/tree/ed19717ec0), [ghostfolio](https://github.com/ghostfolio/ghostfolio/tree/87ebdc510c), [hoppscotch](https://github.com/hoppscotch/hoppscotch/tree/807421e036), [amplication](https://github.com/amplication/amplication/tree/7656495d27), [linkwarden](https://github.com/linkwarden/linkwarden/tree/3bfe4e55ae), [inbox-zero](https://github.com/elie222/inbox-zero/tree/e7f4f579f8), [rallly](https://github.com/lukevella/rallly/tree/799547c747), [AFFiNE](https://github.com/toeverything/AFFiNE/tree/216fe12f27), [teable](https://github.com/teableio/teable/tree/7282031133), [plunk](https://github.com/useplunk/plunk/tree/b2d0aa7260), [umami](https://github.com/umami-software/umami/tree/71b7be5424), [blinko](https://github.com/blinkospace/blinko/tree/328ab1074e).

A script parsed the TypeScript and found every `<client>.<model>.<method>()` whose model is in the app's Prisma schema: **20,582 calls**. Tests, seeds, scripts, migrations and examples are left out by path; background jobs are included. We read 24 random calls, and all were classified correctly. Civitai alone has a quarter of the calls, so trust the median app more than the total.

## 1. Which queries are common

| Calls (share of all 20,582) | All calls | Median app | Range over apps |
|---|---:|---:|---:|
| Read one record: `findUnique` | 21% | 19% | 3–46% |
| Read one record: `findFirst` | 18% | 12% | 5–52% |
| Read a list: `findMany` | 22% | 20% | 11–30% |
| `count` | 3.9% | 4.0% | 2–12% |
| `groupBy` and `aggregate` | 1.0% | under 1% | 0–3% each |
| `update` / `updateMany` | 11% / 6% | 12% / 5% | 7–20% / 2–16% |
| `create` / `createMany` | 7% / 1.6% | 7% / 1.3% | 4–13% / 0–3% |
| `delete` / `deleteMany` | 2.6% / 4.3% | 3% / 5% | 1–8% / 1–30% |
| `upsert` | 1.9% | 1.8% | 0–7% |
| **All writes** | **34%** | **40%** | 25–65% |

| Within the 12,487 reads (`find…`) | All | Median app |
|---|---:|---:|
| No relation loaded | 74% | 72% |
| Relations one / two / three or more levels deep | 18 / 6 / 2% | 18 / 7 / 2% |
| Loads at least one to-many relation | 12% | 14% |
| Chooses columns with `select` / neither `select` nor `include`, so reads all columns | 71 / 19% | 55 / 30% |

| Within the 4,453 `findMany` calls | All | Median app |
|---|---:|---:|
| Sorted (`orderBy`) | 33% | 40% |
| Limited (`take`) | 20% | 28% |
| Pages by `skip` alone / with `cursor` | 4.9 / 3.4% | 5.2 / 1.7% |
| Filter by a list of values (`in`), often ids from an earlier query | 41% | 31% |
| Filter on a related record | 14% | 16% |
| Text search (`contains` and similar) | 2.8% | 2.9% |

- **Totals:** 145 of 219 lists paged by `skip` have a `count` of the same model within 60 lines, but only 18 of 150 with a cursor.
- **Nested writes are rare and small.** Of 4,097 `create`, `update` and `upsert` calls, 4.4% also create or change related records, 1.4% visibly a list of them, and 0.2% two levels deep. In 15% we couldn't see all the data, so the true shares may be higher.
- **Transactions:** 1,114 `$transaction` calls, 898 of them with a function and 216 with an array. Use differs widely: from 1 to 33 per 100 writes.
- **Raw SQL:** 3,821 calls, 2,648 of them in civitai. In the median app it is 3% of all database calls.
- **Size of the schema:** the median app has 58 models. The range is 17 to 513.

**How far this carries:** it counts places in the code, not how often they run. A login check that runs on every request counts once, as does an admin function that hardly ever runs.

## 2. How many queries a request makes

| | Figure | Kind |
|---|---|---|
| Median app, handlers that read: query calls on the longest path through the code | about 2 (apps: 1–42) | counted |
| Median app, handlers that write | about 5 (apps: 2–53) | counted |
| GitLab project page, 11.4 million hits in a week | [40 on average](https://gitlab.com/gitlab-org/gitlab/-/issues/21055) (issue from 2018, opened because some requests exceed 100) | published |
| GitLab's limit per request | [100](https://docs.gitlab.com/development/database/query_count_limits/) | published |

We followed function calls from 6,503 handlers that reach the database. **This is an order of magnitude, not a measurement.** It adds up alternatives of which only one runs, and calls answered from a cache, so large values are too high: the 14 traces we read showed both. It counts a loop once and misses some login checks, so small ones can be too low. We found no published average across apps.

## 3. Typical conditions

| Condition | Evidence | What remains open |
|---|---|---|
| Reads and writes | Business customers' transaction databases: [about 17% of queries are updates](https://arxiv.org/pdf/1109.6885) (2011), against 46% in TPC-C | Old, and not web apps. Our 34–40% writes are places in code, not traffic |
| Page size | Default in validated input: 20 (49 times), 50 (46), 25 (10), 100 (14), 10 (10), counted in all code. Fixed `take` values: median 50, middle half 20–200, including batch jobs | What users actually request |
| Table size | 12 Rails apps: main tables of [usually more than 20,000 rows, many above 1 million](https://hyperloop-rails.github.io/220-HowNotStructure.pdf) (2018) | None for Prisma apps |
| Round trip to the database | AWS: [below 1 ms within a zone, single-digit ms between zones](https://aws.amazon.com/blogs/architecture/improving-performance-and-reducing-cost-using-availability-zone-affinity/); its example assumes 0.3 and 1.5 ms | How many apps are in the same zone. Poolers and proxies add time |
| Connections per process | Prisma 7 with `pg`: [10 by default](https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections/connection-pool); Prisma 6: twice the physical cores plus 1. trigger.dev sets 10, cal.diy 5 when pooled | What most apps set |
| Server process | Vercel's default: [1 vCPU, 2 GB](https://vercel.com/docs/functions/configuring-functions/memory). Langfuse asks for [2 CPUs, 4 GiB](https://langfuse.com/self-hosting/configuration/scaling). | No survey of Node servers found |

**What established benchmarks assume**

| Benchmark | Assumes | Weakness |
|---|---|---|
| [TechEmpower](https://github.com/TechEmpower/FrameworkBenchmarks/wiki/Project-Information-Framework-Tests-Overview), [ended in March 2026](https://github.com/TechEmpower/FrameworkBenchmarks/issues/10932) | A table of 10,000 rows with two integers; 1 to 20 reads by id, or as many updates, per request; up to 512 connections | No relations, filters or pages. Jetty's developers called its plaintext test ["a pathological work load"](https://webtide.com/jetty-in-techempower-benchmarks/) |
| [Drizzle](https://github.com/drizzle-team/drizzle-benchmarks) | A shop with about 370,000 rows (42 MB). By its [request weights](https://github.com/drizzle-team/drizzle-benchmarks/blob/main/bench/requests.ts), 95% of requests read one record, most with relations, and 5% read lists | Our reading: no writes, text search left out of the published runs, database on the app server's machine, so no network, and prepared queries for Drizzle and Prisma 8 |
| TPC-C | A wholesaler; [92% of transactions write](https://openproceedings.org/2013/conf/edbt/TozunPKJA13.pdf) | Far more writes than the business databases above. TPC-E followed to be more realistic, with 23% |

## 4. Common mistakes

| Mistake | Evidence |
|---|---|
| **A query per item in a loop (N+1)** | 887 calls (4.3%) stand directly in a loop: 2.3% of reads, 8.2% of writes. We read 58: 13 of 30 reads and 24 of 28 writes run once per item; the rest are batches, retries or polling. So roughly 3% of all calls, **mostly writes**. Examples: [three counts per folder](https://github.com/documenso/documenso/blob/1af8027891/packages/lib/server-only/folder/find-folders-internal.ts#L66), [an update per reordered item](https://github.com/papermark/papermark/blob/ed19717ec0/pages/api/teams/%5BteamId%5D/datarooms/%5Bid%5D/reorder.ts#L97). In the [Rails study](https://hyperloop-rails.github.io/220-HowNotStructure.pdf) it was behind 15 of 64 problems found by measuring and 9 of 140 reported ones |
| **Lists without a limit** | 41% of `findMany` calls have neither `take` nor an `in` filter (median app 46%). Many are small by nature, such as a team's members, so this is an upper bound. [Another Rails study](https://arxiv.org/html/1607.02561): 35.5% of queries unbounded. In the first, missing paging was behind 15 of 34 pages that didn't scale |
| **Related records without a limit** | 1,382 of the 1,520 reads that load a to-many relation don't limit at least one (91%). Same reservation |
| **Missing index** | 30 of 140 reported problems in the Rails study. Not counted by us |

What Prisma's users report: the most wanted bulk operations are [`upsertMany`](https://github.com/prisma/orm/issues/4134) (621 reactions) and [nested `createMany` with relations](https://github.com/prisma/orm/issues/5455) (501), whose absence leads to loops. Also [Prisma 7 slower than 6](https://github.com/prisma/orm/issues/28845) (116), [slow nested create](https://github.com/prisma/orm/issues/3835) (15) and [ignored limits on related records](https://github.com/prisma/orm/issues/28740).

## What remains a guess

- **How often each query runs.** No source we found gives it for web apps on an ORM. Any mix of requests is our choice and should be called one.
- **The share of reads in web traffic.** "80 to 20" is often quoted; we found no measurement behind it.
- **Table sizes, rows returned and distance to the database** in Prisma apps.
- **Whether these products represent our readers' apps.** They are mostly large and mature.

## Repeat the count

`calls.json.gz` has every call that we counted, and `python3 totals.py calls.json.gz` prints the totals of section 1 from it. To count again, clone the commits linked above into one folder, each under the name in `APPS` at the top of `count.cjs`, and run `node count.cjs <that folder> <result.json>` from a checkout of this repository in which you ran `pnpm install`. Compress the result with `gzip` before you pass it to `totals.py`.
