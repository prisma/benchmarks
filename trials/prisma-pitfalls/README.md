# What makes Prisma apps slow, according to those who complain and those who teach

Researched on 31 December 2026 from public sources. We ran none of the code, so times are the authors' own. "Our reading" marks what we infer. It adds to [what apps do](../app-query-patterns) and [what people measure](../other-benchmarks/users.md).

## Overall picture

**Teachers and complainers talk about different things.** Guides warn of the N+1 loop and of too many connections. The issues that people open at Prisma since 2025 are about waiting for a connection or a transaction, an upgrade that made the app slower, memory, and slow type checking. Not one of these 1,638 issues names N+1 in its title or text. Our reading: people report what they blame on Prisma, not what they blame on themselves. So a low count doesn't mean that a mistake is rare.

**We had planned to measure eight patterns that make an app slow** in [our benchmarks](../../projects/benchmarks-page/spec.md), an online shop under load. Three things follow for them:

1. All eight have support, but unequal. Most wanted is the bulk upsert, and most taught the N+1 loop.
2. Two common ones were missing: **requests that wait because transactions hold all connections,** and **later pages of a long list.**
3. **The cure that is taught for N+1 has a trap of its own.** Guides replace the loop by `include`, and none of the 24 `include`s in the guides we read has a limit. On a parent with many children, that is another of the eight, "a record with all its related records".

## How we counted

| Source | What we looked at | Weakness |
|---|---|---|
| [Issues of prisma/orm](https://github.com/prisma/orm/issues) | All 1,638 opened since January 2025. A keyword search, then sorted by title, and by text for about 40. 92 concern speed, capacity or memory | One judge. Some are causes that Prisma's developers found themselves, not complaints |
| [Discussions of prisma/orm](https://github.com/prisma/orm/discussions) | All 5,869 since 2020, by keyword | Mostly Prisma 2 to 5 |
| [Stack Overflow](https://stackoverflow.com/questions/tagged/prisma) | The newest 2,500 of 3,706 questions, by keyword | Only 150 are from 2025 or later |
| Hacker News | 994 posts since 2023 that name Prisma | Mostly opinions |
| Forum of Vercel | Search results: 19 topics for "prisma pool", none for "prisma cold start" or "prisma N+1" | Simple search |
| Guides | 12 articles that a search engine ranks high; Prisma's docs for 7 and 8; the code of 6 video courses | Not a random sample. Views are unknown |

## What people report

The 92 issues since 2025. Reactions show how many share a problem better than the number of issues does.

| Subject | Issues | Reactions | Typical |
|---|---:|---:|---|
| Slower than the version before, or much CPU time | 20 | 176 | [Prisma 7 slower than 6](https://github.com/prisma/orm/issues/28845) (116), [slower on Lambda](https://github.com/prisma/orm/issues/28082) |
| Waiting for a connection; pool settings | 18 | 34 | [MySQL pool timeout](https://github.com/prisma/orm/issues/28612). For some, the cause was a connection setting |
| Transactions that can't start, time out or hang | 16 | 57 | ["Unable to start a transaction in the given time"](https://github.com/prisma/orm/issues/27990) after moving to the engine without Rust |
| Memory that grows | 11 | 28 | [Prisma 7 needs more than 6](https://github.com/prisma/orm/issues/29331); [plans kept for each new shape of a batch](https://github.com/prisma/orm/issues/30487) |
| More values than a statement may have | 11 | 7 | [Large lists of ids](https://github.com/prisma/orm/issues/26726). They fail |
| Slow type checking, editor or code generation | 10 | 48 | [Type checking in Prisma 7](https://github.com/prisma/orm/issues/29011) |
| A limit that isn't sent to the database | 3 | 15 | [Paging with a cursor](https://github.com/prisma/orm/issues/27094), [related records](https://github.com/prisma/orm/issues/28740) |
| Start and size | 3 | 4 | [Loading Prisma 8 takes about 150 ms](https://github.com/prisma/orm/issues/31601) |

**Older, with far more votes:** [`upsertMany`](https://github.com/prisma/orm/issues/4134) (621 reactions, open), [slow editor with large schemas](https://github.com/prisma/orm/issues/4807) (107, open), [batching of `findMany`](https://github.com/prisma/orm/issues/1477) (89, open), [several queries instead of one join](https://github.com/prisma/orm/discussions/12715) (88 votes), and [slow full-text search](https://github.com/prisma/orm/issues/23627) (68, closed in December 2026).

**Elsewhere,** connections lead, too: 41 of the 2,500 Stack Overflow questions mention them, and 3 mention N+1. The most viewed one on speed or capacity is [a connection timeout](https://stackoverflow.com/questions/73021465/timed-out-fetching-a-new-connection-from-the-connection-pool-prisma) (15,450 views). On Hacker News, 62 posts mention speed near the word Prisma, 10 connections, and 4 N+1.

## What guides teach

- **Warnings in the 12 articles:** connections 11, N+1 10, a missing index 7, paging by cursor 4, the time limit of transactions 3. Two of the 12 mention Prisma 8, so there is hardly any teaching for it yet.
- **Examples are less careful than warnings.** In the 71 guides of Prisma's own docs, without those written for Prisma 7, 39 of 42 `.all()` calls for Prisma 8 have no limit, and 23 of 25 `findMany` calls, most of them for Prisma 7. Our reading: they are demos, but people copy them. The [page on reading data](https://www.prisma.io/docs/orm/fundamentals/reading-data) for Prisma 8 does warn that `.all()` has no limit, and [the one on relations](https://www.prisma.io/docs/orm/fundamentals/relations-and-joins) of the N+1 loop.
- **Courses write in loops.** A [shop course](https://github.com/bradtraversy/prostore/blob/05cc53e466/lib/actions/order.actions.ts) creates each order item, and later reduces each product's stock, with one query per item, in a transaction. Another [looks up one user for each chat](https://github.com/safak/full-stack-estate/blob/f4d40157ad/api/controllers/chat.controller.js). One article [presents 200 queries for 100 items in one transaction as a fix](https://the-practical-developer.online/posts/prisma-performance-patterns-production-nodejs/). It measured a gain by that, from 4,200 to 650 ms, and recommends a single SQL statement for bulk work. This fits [our count of Prisma calls](../app-query-patterns), in which most calls in loops are writes.
- **Old advice survives.** Articles still set `connection_limit` in the URL, which [Prisma 7 with `pg` replaced by `max`](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections/connection-pool). The time to wait for a connection changed with it, from 10 seconds to no limit.

## The eight patterns of our first plan

The plan was changed after this research. [What changed](#what-changed-in-our-plan) stands below, and [the spec](../../projects/benchmarks-page/spec.md) has the patterns as they are now.

| Pattern | Reported | Taught | Verdict |
|---|---|---|---|
| N+1 loop | Rarely to Prisma. One developer: ["I had left a database update query inside a loop"](https://news.ycombinator.com/item?id=46648215) | Most of all | Confirmed. Real cases are often **writes**, and the plan only had one that reads |
| List without a limit, or all related records | Rarely | Seldom warned of, often shown | Confirmed by code more than by complaints |
| Filter without an index | Some | Often | Confirmed. Prisma 8 [creates an index for each relation's foreign key](https://www.prisma.io/docs/orm/contract-authoring/psl-syntax), Prisma 7 leaves it to the developer |
| 50 concurrent lookups | Older issues, mostly on GraphQL | In Prisma 7's docs | Confirmed, for GraphQL. Prisma 8 [has no batching](https://www.prisma.io/docs/orm/coming-from-prisma-orm-7) |
| Bulk upsert | Most wanted of all | Rarely | Strongly confirmed |
| Latest 3 orders of each customer | 4 reactions, "15 s+" in one case | No | Confirmed, few reports |
| Only the latest order of each | [One server that ran out of memory](https://news.ycombinator.com/item?id=44718537) | No | Rare. The same cause as the row above |
| Nested create | [15 reactions](https://github.com/prisma/orm/issues/3835) and [a question](https://stackoverflow.com/questions/69381503/prisma-very-slow-nested-writes-when-connecting-with-remote-db-postrgsql-on-aws) | Shown without warning | Rare |

## What the first plan missed

| Missing | Evidence | Prisma 8, according to its docs | Would the first plan have shown it? |
|---|---|---|---|
| **Transactions that hold all connections,** for example while waiting for a payment service | The two groups above on connections and transactions; [a shop's flash sale failed](https://dev.to/rhythmsaha/my-favorite-failure-of-the-month-and-what-i-learned-19li), though its author blames too many connections from serverless functions | Concerned. [10 connections, 20 s wait](https://www.prisma.io/docs/orm/reference/transactions-and-runtime), and no time limit for a transaction unless set. Prisma 7 limits it to 5 s. Untested | No. The shop's checkout waited for nothing outside |
| **Later pages of a long list** | [Cursor reads almost the whole table](https://github.com/prisma/orm/issues/27094) (10 reactions), [135 s](https://github.com/prisma/orm/issues/27922), [a question](https://stackoverflow.com/questions/70538263/pagination-in-prisma-with-cursor-is-slow) with 6,450 views. 8% of `findMany` calls page | Offset "gets slower on deep pages". With a cursor, Prisma says that 8.0.1 always sends the limit. Untested by us; [one author](https://fabwaseem.com/blog/drizzle-vs-prisma) found a deep offset with relations slow in a release candidate | No, only first pages |
| Many relations over a distant database | 88 votes and [32 reactions](https://github.com/prisma/orm/issues/12582) | One query instead of one per relation, so it should gain | Partly, by the page of an order, but only near the database |
| Memory that grows with varying batches | [Out of memory every 29 hours](https://github.com/prisma/orm/issues/30487) in Prisma 7 | Not mentioned. Untested | No, because each checkout had exactly 3 items |
| A connection for every request on serverless | Vercel's forum, Prisma 7 on Lambda | The [serverless client](https://www.prisma.io/docs/orm/reference/transactions-and-runtime) opens one for each request. Untested | No. Cold start alone doesn't show it |
| Text search that can't use an index | 68 reactions | Has a [full-text index](https://www.prisma.io/docs/orm/reference/orm-client); without one, "PostgreSQL reads every row" | No |
| Very large writes | The 11 issues on too many values | Fails above 65,535 values ([open](https://github.com/prisma/orm/issues/30873)) | No, 100 records are too few |
| Type checking, editor, code generation | 48 reactions, 107 on the older issue | [Generating code takes 3.4 s for 250 models](https://github.com/prisma/orm/issues/31384), measured before the release | No, and it isn't about how fast an app responds |

## What changed in our plan

- **Added:** transactions that hold all connections, and later pages of a long list.
- **Merged:** only the latest order of each customer has the same cause as the latest three, so it isn't measured by itself.
- **Changed:** an N+1 loop that writes stands beside the one that reads; all related records are read with few and with many children; the missing index is on a column that is no foreign key; the checkout has 1 to 5 items.
- **Not measured:** a connection for every request on serverless, text search, very large writes, and the speed of type checking.

## What people were doing, and what they asked

| Situation | In their words | What helped |
|---|---|---|
| Upgraded, and type checking got much slower | ["we literally cannot upgrade to any 7.x version"](https://github.com/prisma/orm/issues/29011) | Going back, then a fix |
| Fast in SQL, slow in Prisma | ["What am i doing wrong?"](https://stackoverflow.com/questions/76387184/prisma-query-is-so-slow-compared-to-mysql-raw-query-what-am-i-doing-wrong) | No answer |
| Errors without a code change, after a new setting at the host | ["after 1 year of never seeing it"](https://community.vercel.com/t/fluid-compute-affecting-prisma-supabase-postgres-connection-pool/6642) | Unknown. The host suggested waiting longer. The app had one connection, as Prisma's docs advised |
| Every part looks healthy | ["Our API Was Fine. Database Was Fine. So Why Were Queries Taking 16 Seconds?"](https://dev.to/jayesh_shinde/how-we-tracked-down-a-mysterious-latency-issue-in-our-aws-lambda-rds-proxy-stack-and-discovered-4h0i) | The metrics of the proxy between app and database, then Prisma 7 with another protocol |
| Choosing between two calls | ["Is a prisma.findMany() significantly slower than a prisma.findUnique()"](https://stackoverflow.com/questions/76029959/is-a-prisma-findmany-significantly-slower-than-a-prisma-findunique-query) | The answer: "Technically yes, but you can measure time" |
| Designing a list | ["Which pagination approach I should select"](https://github.com/prisma/orm/discussions/29506) | Hearing that no way gives both quick deep pages and jumps to any page |

Our reading: most start from a symptom ("slow", "timed out"), not from the name of a pattern, and first want to know whether the fault is theirs, Prisma's or the host's.

## What we checked again

On 31 December, we looked up the main figures a second time:

- **Confirmed:** the 1,638 issues, and that none of them names N+1 (the letters appear only in three pasted pieces of code); the reactions of the 20 issues that are linked with a number; the votes of the older discussion; the views of the Stack Overflow questions; the code of both courses; the article on 200 queries; the defaults in Prisma's docs.
- **Corrected:** the count of calls without a limit in Prisma's guides, what one quotation is about, and what the article on 200 queries recommends.
- **Not checked again:** the sorting of the 92 issues and their sums, the counts of keywords on Stack Overflow and Hacker News, and what the 12 articles warn of. They rest on one reader's judgement.

## What we couldn't reach

Reddit and the Discord archive Answer Overflow refused access, and Neon's forum didn't answer. Of YouTube we saw titles only, and of Medium only search results. We didn't search for talks, or in other languages. Issues before 2025 were sorted by keyword only.
