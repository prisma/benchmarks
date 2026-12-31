# Brief: a page that shows how apps perform with Prisma ORM

## Purpose

**The purpose of this project is to let developers know what performance to expect from Prisma ORM, and to help them build apps that perform well with it.**

To do that, we take tasks that most apps have, such as listing customers with their latest orders, and measure how they perform in an app that is serving requests. We show how to write each one idiomatically in the current version of Prisma, what common mistakes cost and what to write instead, and what changes for those who come from the previous version. We publish the results whether or not they flatter us, and anyone can repeat the measurements. The results also show us where Prisma itself has to get faster.

The current version is Prisma 8 today, and the previous one is Prisma 7. The app is an online shop that we build for this. We publish the results on a page that is updated every night and replaces [benchmarks.prisma.io](https://benchmarks.prisma.io).

## Why we need it

A developer is about to build an online shop and considers Prisma 8. Its busiest page will list customers with their latest orders. What response time can they expect, also under load? How should they write the query, and which ways of writing it are slow? Another developer has such an app on Prisma 7, and wants to know what moving to Prisma 8 would change.

**The current page answers another question:** how fast Prisma 8 is with prepared queries. With these, from its SQL query builder, it handles 42% more requests per second than Prisma 7 with plain ORM calls. Prepared queries are built once and then reused, plain calls are built each time. Our documentation teaches plain calls first for Prisma 8, too, and with them, a busy server is slower on Prisma 8:

- [An independent test](https://news.sulat.com/2026/12/24/prisma-orm-8/) of three reads found that Prisma 8.0.1 answered 22 to 32% fewer requests per second than Prisma 7.10.1.
- In [our first trials](../../trials/prisma-8-first-results/README.md#on-a-server-under-load), the maximum throughput of Prisma 8.0.1 was only 40 to 55% of that of Prisma 7.10.1, and its pauses were longer.

**It also doesn't show how much depends on each query:** how it is written, and what Prisma makes of it. These figures are from [early, rough trials](../../trials/prisma-8-first-results/README.md) of the same versions in December 2026, with a network round trip of about 2.5 ms to the database. `pg` is the raw PostgreSQL driver, without an ORM.

- **The app can cause N+1 queries,** one for a list and one more for each of its records. Reading 50 customers and then the latest three of each one's 1,000 orders in a loop took Prisma 8 about 145 ms. One call that includes the orders took about 5 ms, with an index on customer and order id. With `pg`, it was about 130 and 3 ms.
- **Prisma can cause N+1 queries, too.** Creating a customer with 20 orders of one item each, in one call, took about 115 ms in both versions, and over 40 queries, about one for each order and item. With `pg`, it took about 14 ms and 5 queries.
- **Either version can be the slower one.** For 50 such customers in a later try, Prisma 7 by default [read all their orders](https://github.com/prisma/orm/issues/28740), and took 91 ms where Prisma 8 took 50, with the index on the customer that Prisma 8 creates in a new app. With one that also holds the order id, Prisma 8 took 6, and Prisma 7 with its preview feature `relationJoins` 4. Reading 50 orders and then looking up their customers by id, all at once, took Prisma 8 51 queries and 21 ms. Prisma 7 combines the lookups, and took 2 queries and 6 ms.

## Who it is for

- **Developers who are building on Prisma 8, or thinking of it.** They want to know whether their app will be fast enough, and how to keep it so. Those on Prisma 7 also want to know what would change.
- **Developers who doubt our numbers** and want to check them.
- **People who explain Prisma to others,** in an article, a talk, the documentation or a reply to a user. They need results to cite that others can check.
- **Coding agents** that developers ask about Prisma's performance, or that write their queries. They need a source to rely on and link to.
- **The Prisma team,** to see where Prisma 8 needs work.

## What good looks like

For somebody who comes to the page, in order of importance:

1. **You know what performance to expect.** You find tasks like those of your app. For each, you see the response time (median and 95th percentile), also with more data in the database, and for everyday tasks also under load, with the maximum throughput. For our app as a whole, you see pauses, which these figures hide, how much memory it needs and how long it takes to start.

   We assume that an app with similar queries under similar conditions performs similarly. The page names the conditions, such as the network round trip to the database, and says when a result doesn't carry over. The number of queries usually does, and milliseconds depend on the machine.
2. **You can write your app so that it performs well.** For each task, you see the idiomatic code for Prisma 8. For common mistakes, such as N+1 queries, over-fetching (reading far more than is needed) or a missing index, you see what they cost, how to recognise them in your own app, and what to write instead. Where Prisma itself makes a query slow, the page says so, and whether Prisma lacks a feature or does something inefficient, also when there is no better way to write it yet. For Prisma 8, Prisma 7 and the raw driver, you see how many queries are sent and how long they take.
3. **You can see what changes when you come from Prisma 7:** how response time, maximum throughput, memory and the code differ.
4. **You can see how much time Prisma adds to a request.** The raw driver does the same work without it, and so shows how fast the app could be.
5. **You can trust a result and pass it on.** You can repeat the measurement without our help. The page says what that takes, today a Linux machine. A link to a single result leads to what you cited, with its conditions, version and date, and from there to the newest result.
6. **You can see whether Prisma gets faster over time.** You see how the results have changed over months and from release to release, with unreleased builds shown separately.
7. **You find results for the database that your app uses.** PostgreSQL comes first, others follow once we have measurements, and the page names those without.

## Principles

- **Measure tasks that most apps have.** We choose a task because an app needs it for its users, and not because Prisma does it well. We look at apps built with any tool, because apps on Prisma 7 seldom contain what is hard to write in it. Data and conditions are common ones, too. We measure the tasks in an app that is answering requests. Single calls to Prisma and the database, without the server, explain the results.
- **Write the app as one would on Prisma 8 today,** as its documentation teaches and with what this version offers, including what Prisma 7 can't do.
- **Comparisons can be relied on, milliseconds are approximate,** because these depend on the machine. So Prisma 7, where it supports the database, and the raw driver stand beside every result. They do the same work for the user in the same run, and are written idiomatically, too: Prisma 7 as its documentation teaches, and the raw driver with the SQL that an experienced developer would write. A tool that returns wrong data gets no numbers.
- **Node and Bun have equal standing.** Whatever we measure on one, we measure on the other.
- **Don't blame the developer for what Prisma could avoid.** Developers may expect it to choose an efficient query for their call, and to send no needless ones.
- **Plain ORM calls come first.** If a faster way makes a clear difference for a task, we show it beside them: an option such as `relationJoins`, or [prepared queries](https://www.prisma.io/docs/orm/reference/transactions-and-runtime#prepared-statements-postgresql) as an extra step for the developer. Prepared queries come first only if our guidance steers people to them.
- **Be as frank as possible, also when it is unflattering.** Only then can developers rely on the results, and only then can we improve Prisma and show the improvement. Bad results are as easy to find as good ones.
- **Say what a result means for an app, then its limits.** Conditions and noise are shown, and changes within the noise aren't called progress.
- **Never pass off old results as new, or unreleased builds as released.** Every result shows its version and date, and the page says when new results are missing.
- **Make every result easy to share.** Many people will see a single result through a link, and nothing else. So each can be understood by itself, and always shows its conditions.
- **Coding agents are readers, too.** We want them to treat our results as the authoritative source on Prisma's performance, and to link to them. So an agent can read everything that a person can, including conditions and limits. It should rely on the results because we measured them ourselves, keep them current, and let anyone check them. We never tell it what to recommend.
- **Lead to the next step.** The page links to the documentation wherever that teaches what the page shows. Each section offers its visitor what to do next, such as starting a project or finding slow queries in their own app. The offer follows from the results: after an unfavourable one, it is what helps, and not an upgrade.
- **Use plain words,** for people who have never read about benchmarks.

## What we leave out

- **Other ORMs,** for now. They don't tell you what to expect from Prisma, and can be added later by the same rules.
- **The Prisma platform,** for now. The page begins with Prisma ORM. Later, it is to show how the platform performs, too, such as Prisma Postgres and Prisma Compute. That isn't part of the present work.
- **What serverless hosts add to a cold start.** We measure how long the app itself takes to start, but not the time that the host needs.
- **Advice on servers,** such as how many an app needs for its traffic. We show how Prisma behaves under load.

## Still to be decided

- **Before the new page goes live:** whether it keeps the name and address of the current one, and where links to the old results lead. Name and address have to leave room for the platform.
- **Only after our own new measurements:** whether anything changes about the current page's results. They stay public.

## How we'll know it works

- After using the page, a developer can say what performance to expect from Prisma 8 in the app they have in mind, how to write its main tasks, and which mistakes to avoid, or what moving from Prisma 7 would change. We judge this once the page is public, by what its users say, and not by AI agents that play them.
- A coding agent that is asked about Prisma's performance answers with our results and their conditions, and links to them.
- A developer measures their own app, and it performs roughly as the page led them to expect.
- Somebody outside Prisma repeats our measurement and agrees with it.
- We make something faster because the page showed it was slow, and the page then shows the gain.
