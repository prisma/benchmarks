# Who comes to the page, and what for

*Who the site is for, as persons. It follows from the [brief](brief.md).*

Five people. Each has work and goals that have nothing to do with benchmarks. They come when a question in that work leads them here, and leave with something for it. **None of them wants a benchmark for its own sake. They want an app that is fast enough, a decision that holds, or a repair in the right place.**

The five are invented, from what people did and wrote in public. [How sure we are](#how-sure-we-are) says what they rest on. *(assumed)* marks what we have no evidence for.

| | Their work | What they decide | The question they bring |
| --- | --- | --- | --- |
| **Nora** | Builds a new app with a small team | Which database tool the app is built on | Will my app be fast enough on Prisma 8? |
| **Daniel** | Keeps an app running that customers use, on Prisma 7 | Whether to move to Prisma 8, wait, or leave Prisma | What happens to my app if we move? |
| **Priya** | Teaches and writes about backend tools | What to tell the people who rely on her | Is this true, and why does another test say the opposite? |
| **Marta** | Explains Prisma to others | What she can say about its performance, and with what proof | Which result backs up what I want to say? |
| **Jonas** | Works on Prisma ORM | What to make faster next | Where does Prisma cost users most? |

**Nora and Daniel come first.** Both have to know what performance to expect from Prisma 8 in an app of their own, and how to write it so that it performs well. Where they need different things, Nora comes before Daniel, because the page's question is hers. Priya needs the same answers and the conditions behind them. Marta passes their questions on, and needs an answer that she can link to. Jonas needs the same results, but no page of his own.

## Nora builds a new app

Nora leads a team of three that is building an online shop. She answers for it working when customers come, and for what the team can still change in two years. She has weeks and not months, and no time to try every tool. Her coding agent writes much of the code, and has its own opinion on which tool to take.

- **Nora wants to** choose a database tool once and get on with the shop, know that it still responds quickly when customers come, and be able to defend her choice.
- **She knows** her app: its pages, its lists, and roughly how many visitors she hopes for. She writes simple SQL. She doesn't know how many requests per second her visitors will make *(assumed)*.
- **She has heard** that Prisma is slow. Articles and videos mostly put it as "Prisma or Drizzle?".
- **She fears** that everything is fast with her test data and slow a year later *(assumed)*.
- **She comes** while Prisma 8 is on her shortlist. She comes back when she has two ways to write a query and wants to know [which is faster](https://stackoverflow.com/questions/76029959/is-a-prisma-findmany-significantly-slower-than-a-prisma-findunique-query).
- **She leaves with** a yes or no for her app, and the few mistakes to avoid while building it.

## Daniel keeps an app running

Daniel is one of three developers of a booking system that customers have used for years. It has hundreds of Prisma queries and mostly works. He plans its upgrades, and has to explain it when something gets worse.

- **Daniel wants to** keep the app up to date without surprises, spend the little time for upkeep where it counts, and say beforehand what an upgrade will change.
- **He knows** which requests are his heaviest. He has read that Prisma 8 handles 42% more requests, and that others measured it as slower.
- **He fears** weeks of work after which the app is slower or needs a larger server. Prisma 8 changes how queries are written, so all of his have to be rewritten.
- **So he weighs three ways:** move to Prisma 8, stay on Prisma 7 for now, or use the rewrite to change to another tool. One team kept its upgrade [on hold until ordinary calls cost no more than in Prisma 7](https://github.com/prisma/orm/issues/31736). Another moved its app to Prisma 8, measured, and [chose Drizzle instead](https://github.com/zoonk/zoonk/pull/4906), because it "takes the same rewrite".
- **He comes** when a new major version is out, and again when a later release promises to be faster.
- **He leaves with** a plan: move, wait for something specific, or first try the one request that worries him.

## Priya tells others what to use

Priya teaches backend development, in a course and in articles that thousands of developers read. Her readers, and the teams that she advises, build what she shows them. When a new version comes out with a large number in the headline, they ask her whether it is true.

- **Priya wants to** give advice that is still right in a year, show code that doesn't get her readers into trouble, and never pass on a vendor's claim that falls apart.
- **She knows** how benchmarks mislead: one tool's queries tuned and the other's not, conditions that nobody mentions, a single "42% faster". She looks for these first. She often measures for herself, with a small app on her laptop, and has no time for more.
- **She fears** a mistake of her own in public. One author found that an endpoint which looked 28 times faster [had returned an error every time](https://github.com/zaxovaiko/prisma-typeorm-drizzle-benchmark), and corrected the article.
- **She comes** by a link, often to a single result, with a doubt or with her own numbers beside ours.
- **She leaves with** an explanation that she can defend, a result to cite with its conditions, or a correction for us.

## Marta explains Prisma to others

Marta works at Prisma, and it is part of her job to say what Prisma is like: in an article or a talk, in the documentation, in the notes of a release, to a customer who is deciding, or in a reply to somebody who complains. Performance comes up in all of them. She doesn't work on the ORM herself, so she asks a colleague for something to cite.

- **Marta wants to** say something about Prisma's performance that is correct and that others can check, without asking a colleague each time, and not have to take it back later.
- **She knows** her topic and her audience. She doesn't know our names for the tests, or how they were measured *(assumed)*.
- **She fears** to cite a number that is out of date, that leaves out a condition, or that somebody takes apart in public.
- **She comes** with one specific topic, such as loading related records or the difference to Prisma 7. Sometimes she has minutes, for a reply, and sometimes days, for an article.
- **She leaves with** a result and a link to exactly that. Or she knows that what she wanted to say isn't true.

## Jonas works on Prisma ORM

Jonas is an engineer at Prisma and wants the ORM to be fast in the apps that people really have. He hears that it is slow, mostly without the query or the conditions.

- **Jonas wants to** repair what costs users most, know the cause and not only the symptom, and show that a change helped.
- **He knows** the code well, and so easily takes for important what is only interesting *(assumed)*.
- **He comes** before he chooses what to work on, after a release, and when a user reports a slow query.
- **He leaves with** a cause to work on, or with proof that a change helped, for the people who waited for it.

## What each of them asks

All their questions, and what an answer has to contain, are in [Questions](questions.md).

## What they expect of an ORM

These expectations explain why they ask what they ask, and what disappoints them. What the page has to answer follows from its [purpose](brief.md), and not from this list. All of them take them for granted, and notice only when one isn't true. The sentences are ours, put as such a person would say them.

1. **"My app answers quickly, also when many people use it."** Requests don't fail because they waited too long for a connection to the database.
2. **"It doesn't run out of memory."** Not when many requests come at once, and not after it has run for days.
3. **"The ORM turns my call into an efficient query."** It doesn't send fifty queries where one would do, or read thousands of rows to give me three.
4. **"A request takes hardly longer than with SQL that I write myself."**
5. **"What is fast today stays fast when I have more data."** Not everything here is up to the ORM. If an index is missing, it can't help.
6. **"A new server is ready quickly."** This matters most where servers are started for each burst of visitors.
7. **"A new version makes none of this worse."**

If an app is slower than they expect, they first want to know whose fault it is: their own code or database schema, Prisma, or the host. What they do next depends on it. If Prisma sends an inefficient query or lacks a feature, they need another call or SQL.

## What follows from it

- **They think in requests of their own app, and not in versions of ours.** Even Daniel, who compares two versions, asks what happens to his app.
- **Performance is one part of a decision for or against Prisma.** Another is what the code is like to read and to write. The page shows the code beside each result, and makes no claim about it.
- **"Fast enough" and "faster" are different questions.** Nora can build on something that is slower than something else, if it is fast enough for her shop. A comparison alone doesn't answer her.
- **They run their apps on Node or on Bun,** and each needs results for their own. Bun is also what Prisma's own hosting runs apps on. So results for Bun are no side note.
- **What somebody does about a slow query depends on its cause.** So each slow query has to say whether the cause is the app, its database schema or Prisma. People arrive with the symptom, and don't know the name of the cause.
- **Being new, or having a slow app today, is a situation, and no person of its own.** It can happen to Nora or Daniel.
- **People who argue about Prisma and Drizzle on social media are no person of their own.** Some are Daniel after a disappointing upgrade. The others want to win an argument, and the page has nothing to give them for that. But Nora reads what they post *(assumed)*. So a single result has to stay true when somebody cuts it out and posts it: with its conditions, its version and its date, also when it is unflattering.
- **Many arrive in the middle,** by a link to a single result, from Marta, Priya, a colleague or a search. They haven't read what stands before it. So each answer has an address of its own, and can be understood by itself.
- **A link that somebody has cited must not say something else later.** Results change every night, so a cited result has to stay what it was, with its date, and lead to the newest one.
- **Some won't come themselves, but send their coding agent** *(assumed)*. The agent passes on what it finds, with or without the conditions.

## How sure we are

**The five are drawn from what people wrote and did in public, and from the work at Prisma, and not from interviews.** The first who use the page may change them.

- **Daniel** is the best supported. Whether to move was the question asked most often about Prisma 8. The issue about [Prisma 7 being slower than 6](https://github.com/prisma/orm/issues/28845) has 116 reactions, and people there describe his situation: a large app in production, no time for a rewrite, and a choice between waiting and leaving.
- **Priya** is drawn from [14 authors who measured Prisma 8 themselves](../../trials/other-benchmarks), and from [the articles and courses](../../trials/prisma-pitfalls) that teach Prisma. Some of the 14 are rather Daniel, because they measured their own app before a decision. Some courses show queries in loops, so what she teaches decides what many apps do.
- **Nora** is the developer for whom the [purpose](brief.md) was written. Those who are still choosing seldom write in public, so we mostly know what they are given to read. In one test, coding agents that were told to choose a tool [all took Drizzle](https://github.com/fullstack-school/drizzle-vs-prisma).
- **Marta** is known from the work at Prisma: colleagues regularly ask for results that they can cite.
- **Jonas** follows from the purpose, which names the Prisma team.
- **The expectations** rest on complaints. We sorted the 1,638 issues opened for Prisma ORM since January 2025: 92 concern speed, capacity or memory. Users supported most those about a new version that is slower (176 reactions), then transactions that can't start or time out (57), waiting for a connection (34), and memory that grows (28). One caution: people report to Prisma what they blame on Prisma. Mistakes of their own are rare there, though [real apps contain them](../../trials/app-query-patterns).
- **Not covered:** posts on X and Reddit, which our tools couldn't read, and people for whom Prisma is fast enough, who say nothing.

## Open questions

- The page [leaves out other ORMs](brief.md#what-we-leave-out). But Daniel may compare Prisma 8 with one, and Nora's articles do. What does the page say to somebody who asks?
- How much of the single calls, which explain the main results, does the page show, and where?
