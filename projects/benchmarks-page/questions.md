# What people ask, and what an answer contains

*What the [people](people.md) want to know, and what an answer has to contain. It follows from the [goals in the brief](brief.md#what-good-looks-like).*

Eleven questions: those of Nora, Daniel and Priya, in the order in which each would ask them, one that all of them share, one for Marta, who has to back up what she says, and one that comes up only when somebody reads an answer: what app is this? A part of the site that answers none of them has no place on it.

## Nora: which tool is my new app built on?

| | Question | What the answer contains | What she does next |
| --- | --- | --- | --- |
| **1** | Will my app be fast enough on Prisma 8? | For a task like hers: the code, the number of queries, the response time (median and 95th percentile), how it changes with more data and under load, and the maximum throughput. For the whole app, also pauses, memory and cold start. What of this carries over to her own app, and what doesn't. Whether her database is among those measured | Builds on Prisma 8, or takes something else |
| **2** | What would make it slow, and what do I write instead? | Each slow way beside the better one: the code, the number of queries and the time of both, on few and on many records. How to recognise it in her own app, for example by a statement that the query log repeats for each record. Whether the app, its database schema or Prisma causes it, and if it is Prisma, whether it lacks a feature or does something inefficient. If Prisma has no better call, the SQL | Writes the query, or changes it |
| **3** | Isn't Prisma slow? | How much of a request's time is Prisma's, beside the same request with `pg` | Accepts it, or uses SQL for this request |

## Daniel: do we move from Prisma 7?

| | Question | What the answer contains | What he does next |
| --- | --- | --- | --- |
| **4** | Which of my requests get faster on Prisma 8, and which get slower? | Both versions for every task under the same conditions, the slower ones as easy to see as the faster ones. Response time and maximum throughput. For the whole app, also pauses, memory and cold start | Moves, waits, or tries the one request that worries him |
| **5** | What can I write in Prisma 8 that Prisma 7 has no call for, and is it faster? | The code of both for the same task, and how many times faster or slower it is | Weighs it against rewriting his queries |

## Anybody who uses Prisma, or may use it: where is it going?

| | Question | What the answer contains | What they do next |
| --- | --- | --- | --- |
| **6** | Is Prisma getting faster? | Each result over many months, for the last release of Prisma 8, the unreleased build, Prisma 7 and `pg`, with the days of the releases marked. Soon after launch, that is only a few weeks, and the site says so | Nora sees whether Prisma improves before she builds on it. Somebody on Prisma 8 decides whether to update. Daniel decides whether to wait. Priya and Marta see whether what they have said still holds. Jonas sees whether his change lasted |

## Priya: what do I tell the people who rely on me?

| | Question | What the answer contains | What she does next |
| --- | --- | --- | --- |
| **7** | Is this comparison fair? | For one result: the code and SQL of each tool, versions, data, server, load, and what limited it | Cites it, or proposes a correction |
| **8** | Why does another test say the opposite? | Results for the conditions that change the outcome: the load, plain or prepared queries, Node or Bun, the number of rows and, for part of the tests, the network round trip to the database. And those that we don't vary: the number of connections and the processor. What encryption and a disk change is measured once. How much of a difference each condition explains, as far as somebody has measured it, and what stays unexplained. The version, and whether a tool was tuned | Explains the difference, and says what nobody knows |
| **9** | Can I repeat it? | One command, how long it takes, what it needs (Linux and four CPU cores), and how close her results should be to ours | Repeats it, and compares |

## Marta: what can I prove this with?

| | Question | What the answer contains | What she does next |
| --- | --- | --- | --- |
| **10** | Which result backs up what I want to say, or shows that it isn't true? | One of the answers above, found by the topic or in everyday words. A link to exactly this answer, which can be understood without the rest of the site. The date and versions, and whether there is a newer result | Cites it with the link, or changes what she says |

## Anybody who reads a result: what app is this?

| | Question | What the answer contains | What they do next |
| --- | --- | --- | --- |
| **11** | What app was this measured in, and how much of it is like mine? | What the app is for, who uses it, and what they do in it. For each query on the site: who needs it, for what, how often, and on how much data. What can make it slow, under which condition, and who causes it, as in question 2: the app, its database schema, Prisma and in which version, or the task itself with any tool. And what the app's users would notice. How the data hangs together. What a real app has that this one doesn't. Whether it runs already, or is still being built | Nora and Daniel find the part of the app that is like theirs, know which of their own requests to worry about, and go to those results. Priya judges whether the example is a fair one. Marta can say in a sentence what was measured |

**The answer is right when a visitor recognizes their own app in ours.** Most of them don't build a shop. So the kind of query comes first, and the shop is the example for it. What they look for are their own screens, the size of their data, and what their users would notice. We test it with people whose apps are quite different, such as a booking tool, a dashboard or a content site: they have to find their part without help.

**Nobody brings this question along, and everybody has it.** All answers are given by the example of one app. Whoever doesn't know the app can't tell what a query is for, whether 50 customers with 1,000 orders each are many, or whether the result says anything about their own app. And whoever doesn't know why a query costs something has no reason to look at its result. That is different from question 7: there, somebody doubts the comparison and asks how we measured. Here, somebody wants to understand it.

## Jonas has no questions of his own

He finds what to repair in the answers to 2 and 3, where Prisma is the cause, and sees in 6 whether a release helped. Which unreleased build made a query slower is a question for the [nightly check](../../README.md#every-night). The site shows the newest unreleased build only to say what the next release will bring.

## What holds for every answer

**An answer introduces what it takes for granted.** We found the questions above by asking what people want to know. That misses what they need to know to understand us, because they can't ask for it beforehand. So for each answer, we also ask what it mentions that its reader has never met. This is what our answers rest on, and none of the five people brings all of it:

| What | Who doesn't have it | Without it |
| --- | --- | --- |
| The app | everybody | question 11 |
| Who makes the site: the team that develops Prisma | everybody who comes by a link | They can't weigh a maker's own results |
| What Prisma ORM is, and that Prisma 8 is the current version and Prisma 7 the one before | Nora, who has only heard the name | She doesn't know which code is meant for a new app |
| Why SQL without an ORM stands beside each result: it shows how fast the same work can be, and is no advice to do without Prisma | Nora | She takes it for a competitor |
| How to read a figure: median, 95th percentile, maximum throughput, network round trip, pause | everybody but Priya and Jonas | They see a number, and not whether it is good |
| Why the thing costs something at all | everybody but Jonas | They see a list of operations, and no reason to open one |
| Which kind of measurement it is: the app under load, a single call, or a trial from before | everybody | They take one for the other |
| Names in the code, such as `db`, or `after` for the last id of the page before | whoever is new to Prisma 8 | They can't use the code |

[The outline](site.md#where-the-site-introduces-things) says where each is introduced. Mostly, a word at the place is enough.

**The first two questions matter most.** 1 asks what to expect, and 2 how to build an app that performs well: the two halves of the [purpose](brief.md). 2 is what Nora and Daniel can change themselves, and it can make more difference than the version: in [our trials](../../trials/prisma-8-first-results), reading 50 customers and their orders in a loop took about 30 times as long as in one call, in Prisma 8.

**Somebody whose app is slow today asks 2 from the other end.** They write "slow" or "timed out", and hardly anybody names a pattern such as N+1. So an answer has to be found by the symptom, too, and has to help tell the app's fault from Prisma's and the host's. That is our reading of a few dozen reports.

**Nobody knows our names for the tasks.** So each has a description by which people recognize it in their own app: what it reads or writes, whether it loads related records, and how many rows come back.

**The comparison can be relied on once the results prove steady, and the milliseconds are approximate.** That is enough for 1: whether a request takes about 5 or about 6 ms doesn't decide whether an app is fast enough, and whether it takes 5 or 130 does.

**The site shows how Prisma performs, and Nora judges whether that is fast enough.** It doesn't turn her visitors into requests per second, or advise on the size of a server. It does explain what a rate means: 10 requests per second are 36,000 in an hour. *Rejected:* a verdict such as "fast enough for 5,000 visitors a day", because it is about her app and her server, and not about Prisma.

**A better way can be slow itself.** Guides replace a loop by `include`, mostly without a limit. If a customer has thousands of orders, that reads them all. So this way is measured with 50 and with 1,000 orders for each customer. A slow way can also stay hidden until an upgrade: without an index on the relation, a list of the latest records took 36 ms on Prisma 7, and 693 on Prisma 8. An upgrade adds no index.

## What we don't measure

People report these causes, too, and an answer to 2 has to name them, so that nobody looks for them in our results: the settings of a host, a new connection for each request on serverless hosts, a search for words in a text, very large writes, and slow type checking.

## Which of them have been asked

| Question | Asked in public |
| --- | --- |
| 4 | By far the most often, about Prisma 8 for example ["before I commit to Prisma 8 since its a massive migration effort"](https://github.com/prisma/orm/issues/28845#issuecomment-5454259697). The same question was asked about Prisma 7: that it is [slower than Prisma 6](https://github.com/prisma/orm/issues/28845) is the best supported complaint about speed since 2025 |
| 7, 8 | Often, about [Prisma 7](https://github.com/prisma/orm/issues/28794) and Prisma 8: why don't I see the gain that Prisma announced? |
| 1, on servers | About memory [that grows](https://github.com/prisma/orm/issues/29331), and start time [on serverless hosts](https://github.com/prisma/orm/issues/28082) |
| 2, by the symptom | Often: [a timeout while waiting for a connection](https://stackoverflow.com/questions/73021465/timed-out-fetching-a-new-connection-from-the-connection-pool-prisma), or [errors after a new setting at the host](https://community.vercel.com/t/fluid-compute-affecting-prisma-supabase-postgres-connection-pool/6642) |
| 2, before writing the code | ["Is a prisma.findMany() significantly slower than a prisma.findUnique()"](https://stackoverflow.com/questions/76029959/is-a-prisma-findmany-significantly-slower-than-a-prisma-findunique-query), and [which kind of paging to choose](https://github.com/prisma/orm/discussions/29506) |
| 3 | By users: ["What am i doing wrong?"](https://stackoverflow.com/questions/76387184/prisma-query-is-so-slow-compared-to-mysql-raw-query-what-am-i-doing-wrong), about a query that is fast in SQL |
| 6 | ["When will ordinary ORM calls in Prisma 8 cost no more than in Prisma 7?"](https://github.com/prisma/orm/issues/31736). After each release of Prisma 7, others asked in the [issue about its speed](https://github.com/prisma/orm/issues/28845) for new measurements |
| 9 | People who publish bare numbers are asked for their code, also [by Prisma](https://github.com/prisma/orm/issues/28845) |
| 10 | Within Prisma, and not in public |
| 11 | Not asked, because it only comes up on our site. The first readers of our pages didn't know what "the shop" was, took figures from other tests for the shop's, and looked for a page about it |
| 1 as a whole, 5 | We haven't found them asked in these words. They follow from the [purpose](brief.md) or from our work |

The sources are in [`trials/other-benchmarks`](../../trials/other-benchmarks). People also ask which is faster, Prisma or Drizzle. The site [leaves that out](brief.md#what-we-leave-out).
