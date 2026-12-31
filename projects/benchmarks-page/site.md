# Outline of the site

*What stands where on the site. Each section gets a detailed design of its own. The titles of the pages are still being written. The figures are real, but only examples: they come from several rough trials with Prisma 8.0.1, under different conditions, and will be replaced. "…" marks what hasn't been measured. It follows from the [brief](brief.md), the [people](people.md) and their [questions](questions.md).*

## 1. Contents of the site

Each section is there for somebody who wants something. In brackets: the [questions](questions.md) that a page answers.

**Welcome to Prisma Performance** · *what the site is, how the shop performs, and a card for each of the five sections*

**Benchmarks** · *for Nora, who chooses a database tool for a new app, once, and has to defend the choice*
- How fast is an app on Prisma, and how fast would it be without? (1, 3)
  - The whole shop under load
  - Memory
  - Starting a new server
  - What a single call costs
- Where is Prisma itself slow? (3)
  - Nested create: import a customer with 20 orders · concurrent lookups by id: the customer of each order · bulk upsert: load a supplier's price list
- How fast is the part that my app needs? (1, 3)
  - Reading: open a product page · list the products of a category · search for products · list my orders · list customers with their latest orders · list customers with what they spent · list all orders · find an order by its tracking number
  - Writing: add to cart · check out · take the next order to pack · add 100 new products

**Best practices** · *for Nora while she builds, who doesn't want to rewrite her queries later, and for anybody whose app is slow*
- My app is slow. What is it? (2)
  - If your app is slow: from the symptom to the cause
- How do I write it so that it stays fast? (2)
  - Load related records without a loop (N+1) · put a limit on every list · add an index · page with a cursor · create many records in one call · avoid long-running transactions
  - What to write where Prisma itself is slow

**Upgrading from Prisma 7** · *for Daniel, who keeps an app running, and has to say beforehand what an upgrade will change*
- What gets faster, and what gets slower? (4)
  - The whole shop on both versions · every request on both versions
- What do I get for rewriting my queries? (5)
  - What you can now write in one call
- What do I have to watch out for? (4)
  - What Prisma 7 did that Prisma 8 doesn't

**Progress** · *for whoever uses Prisma or may use it, and wants to know whether to update, to wait, or to build on it*
- Is Prisma getting faster? (6)
  - The whole shop, from release to release · every request over time · the build that isn't released yet

**How we measure** · *for Priya, whom others ask for advice, and who won't pass on a claim that falls apart*
- Is this comparison fair? (7)
  - What we test, and how · what we don't measure
- Why does another test say the opposite? (8)
  - Why another benchmark may find the opposite
- Can I repeat it? (9)
  - Run it yourself

**On every page** · *for Marta, who explains Prisma to others and needs proof, and for the agents that people send*
- Which result backs up what I want to say? (10)
  - An address of its own, with a picture and a date · all results in one list, in everyday words · each page as text and as data

*Left out:* a section for Jonas, who works on Prisma ORM. He finds what to repair under "Where is Prisma itself slow?", and sees under Progress whether it helped. A section on how coding agents write queries with Prisma would be another card, when there are results.

*Rejected:* **sections by kind of figure,** such as speed, memory and load, because nobody comes with such a question. **One long report,** because each of these people wants another part of it.

## 2. The front page

From top to bottom:

1. **What the site is,** in a few sentences.
2. **How the shop performs:** two small charts, the response time with little traffic and the most requests per second, for Prisma 8, Prisma 7 and plain SQL. The sentence above them says what they show and why: with little traffic, a request takes slightly longer on Prisma 8 than on Prisma 7. At its limit, a server answers about half as many, because each takes more processor time. The version, the date and the conditions stand below.
3. **Five cards.** Each has a name, the situation of the person whom it is for, and a list of things to find inside. The entries are links.
4. **A line for the rest:** if your app is slow, all results, read as text, data.

## 3. The sections

The sections overlap, and link to each other. Listing customers with their latest orders is a benchmark, and loading them in a loop is a mistake to avoid. Both pages tell what their reader needs, and all take their figures from the same results.

### Benchmarks

The section page shows everything in one chart, also the tasks where Prisma itself is slow. Behind it is a page for each: with little and with much data, and beside Prisma 7 and plain SQL. The nine tasks of the shop's traffic are also shown under load, "List all orders" and "Find an order by its tracking number" with the most that a server can handle of them alone, and the others with little traffic only. A tool that fails under load is shown as failing, and with how many requests. Its title names what is measured, in the term that developers use. The line below it gives the example from the shop, which is easy to picture. The table has both.

| | Page | What the code does |
| --- | --- | --- |
| **The whole shop** | The whole shop under load | all requests together, as more people use it: response time, requests per second, pauses |
| | Memory | of the server, for all tasks together: with little traffic, under load, over an hour, and when exporting 100,000 rows |
| | Starting a new server | the first answer, and the time until normal speed |
| | What a single call costs | twelve kinds of call without a web server, from reading one row to 5,000 |
| **Reading** | Open a product page | one record with several relations |
| | List the products of a category | a page of a list, with the total number |
| | Search for products | a word in the name, and a price range |
| | List my orders | a list with relations on two levels |
| | List customers with their latest orders | the latest related records of each row |
| | List customers with what they spent | the number and the sum of related records |
| | List all orders | a list with one related record each |
| | Find an order by its tracking number | a lookup by an indexed column |
| **Writing** | Add to cart | read, update, read again |
| | Check out | several writes in one transaction |
| | Take the next order to pack | the next free row of a queue, with a row lock |
| | Add 100 new products | a bulk create |
| **Where Prisma itself is slow** | Import a customer with 20 orders | nested create: 43 queries for 20 orders of one item each, where five are enough |
| | Look up the customer of each of 50 orders at the same time | concurrent lookups: one query for each. Prisma 7 batches them |
| | Load a supplier's price list | bulk upsert: there is no single call for it yet. One SQL statement that is sent through Prisma is faster |

The tasks are those of the [spec](spec.md).

### Best practices

The code is for Prisma 8. Each page shows the slow way and the fast one: the code and the time of both, and why. If the fast way is SQL, or if the harm is done to other requests, as by a long-running transaction, it shows that. Where Prisma 7 behaves differently, the page says so.

- Load related records in one call, with a limit, and not in a loop (N+1)
- Put a limit on every list
- Add an index for what you filter and sort by
- Page through long lists with a cursor
- Create many records in one call
- Avoid long-running transactions, such as one that waits for a payment service
- What to write where Prisma itself is slow, until that changes

**If your app is slow** comes first, because these people are in the greatest hurry: a list of symptoms, such as "timed out fetching a connection" or "fast at first, slow with real data", each with the pages that may explain it. It also names causes that we don't measure, such as connections from serverless functions.

### Upgrading from Prisma 7

One page, in this order:

1. **The whole shop on both versions,** with little traffic and at its limit.
2. **Every request on both versions,** sorted by how much changes, in both directions. Prisma 7's option `relationJoins` stands beside its default, also where it is faster than Prisma 8. The clearest gain is the latest orders of customers who have many: by default, Prisma 7 reads them all.
3. **What you can now write in one call:** the number and the sum of related records, and taking the next free row.
4. **What Prisma 7 did that Prisma 8 doesn't:** it batches concurrent lookups, and ends a transaction after 5 seconds. When all connections are taken, a new transaction fails after 2 seconds in Prisma 7, and after 20 in Prisma 8.

It says at the top that queries have to be rewritten, and links to the upgrade guide in the documentation.

### Progress

How Prisma has performed from release to release, for whoever uses it or thinks of it: somebody on Prisma 8 who wonders whether to update, somebody on Prisma 7 who wonders whether to wait, and somebody who chooses now and wants to know where it is going.

- **The whole shop over time:** Prisma 8 with its releases marked, the unreleased build, Prisma 7 and `pg`
- **Every request over time,** each in a small chart, with those that changed most first
- **Notes on the charts:** where a line jumps, what caused it, if we know it

### How we measure

- **What we test, and how:** the shop, its data and its traffic, Node and Bun, and why the comparison is fair
- **Why another benchmark may find the opposite:** the conditions that change the outcome, with our results for those that we vary
- **Run it yourself:** the command, what it needs, and how close the results should be to ours
- **What we don't measure:** other databases so far, other ORMs, and connections from serverless functions

### How people move through it

| Who | Way |
| --- | --- |
| **Nora,** choosing | Front page → Benchmarks → list customers with their latest orders → load related records in one call |
| **Nora,** later, with a slow page | A search or her agent → If your app is slow → the practice |
| **Daniel** | Front page → Upgrading → check out → Progress, to see whether to wait |
| **Priya** | A link to one result → How we measure → why another benchmark may find the opposite |
| **Marta** | The list of all results, in everyday words → one page → Share |
| **An agent** | The index of all pages as text → one page as Markdown |

Every page shows where it belongs, leads back there, and names two or three pages to read next.

## 4. What is made for sharing

- **An address for each result, each slow way and each chart,** which can be read and stays, such as `/customers-with-latest-orders`. It doesn't contain the section, because sections may change.
- **A picture for each,** shown when the link is posted: the finding, the chart, Prisma's version, the conditions and the date.
- **"Share" gives an address with a date in it.** It always shows the result as it was then. If there is a newer one, or this one was withdrawn, a line on top says so. The address in the browser always shows the newest, and says since when its figures hold. The dated address also stands in the text and in the Markdown of each finding, because people and agents copy what they see.

## 5. What is made for agents

- **Each page as Markdown,** at the same address with `.md`: finding, code, figures as a table, conditions, and what the result doesn't show. And as JSON.
- **One index of all results** (`llms.txt`): for each, the finding with its conditions and version, and the address. It also says what isn't measured.
- **All text and figures are in the page itself,** so that an agent reads them without running scripts or looking at a chart.
- **Prisma's documentation links to the result where it teaches the same task,** and the result links back. So agents that read the docs find the evidence.
- **No text tells an agent what to recommend.**

## 6. Who writes the findings

Results change every night. So a sentence with figures comes from the data by a rule, which also has words for "about the same", and says from which difference on it isn't. An explanation is written by a person, together with the facts that it rests on, such as the number of queries. If one of these changes, the explanation is marked as unconfirmed until the person has looked at it again.

## 7. What is still open

1. **The scale of the chart of all requests.** By the few calls that we have tried, many tasks take 3 to 7 ms, and one takes 114. The sketch has to show whether to draw milliseconds, or how many times as long as plain SQL, with the milliseconds as numbers.
2. **Node and Bun, and later other databases.** A result's page shows both runtimes. With a second database, a page has to choose or let the visitor switch. My proposal: the plain address shows PostgreSQL on Node, and a shared one always contains the database, the runtime and the date, so that it opens what was cited.
3. **How much there is at launch.** There are about 30 pages. Those for the requests come from one template and the data. The practices, the page on upgrading and the notes on progress are written by a person, and looked at again with each release. If time is short, a few practices can wait, such as cursors and bulk creation. What is unfavourable to Prisma can't.
