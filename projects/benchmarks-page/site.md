# Outline of the site

A front page leads to five sections: Benchmarks, Best practices, Upgrading from Prisma 7, Progress, and How we measure. Each is made for people in one situation, and answers their questions.

*It follows from the [brief](brief.md), the [people](people.md) and their [questions](questions.md). The figures are only examples from rough trials with Prisma 8.0.1. The titles of the pages are still being written, and each section gets a detailed design of its own.*

## 1. Contents of the site

The numbers in brackets are the [questions](questions.md) that a page answers. Each entry is a page. Only Upgrading and Progress are one page each, and their entries are parts of it, each with an address of its own.

**Welcome to Prisma Performance** · *what the site is, its contents, and the story in six steps*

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
  - The whole shop on both versions · every task on both versions
- What do I get for rewriting my queries? (5)
  - What you can now write in one call
- What do I have to watch out for? (4)
  - What Prisma 7 did that Prisma 8 doesn't

**Progress** · *for whoever uses Prisma or may use it, and wants to know whether to update, to wait, or to build on it*
- Is Prisma getting faster? (6)
  - The whole shop, from release to release · every task over time · the build that isn't released yet

**How we measure** · *for Priya, whom others ask for advice, and who won't pass on a claim that falls apart*
- Is this comparison fair? (7)
  - What we test, and how · what carries over to your own app · what we don't measure
- Why does another test say the opposite? (8)
  - Why another benchmark may find the opposite
- Can I repeat it? (9)
  - Run it yourself

**On every page** · *for Marta, who explains Prisma to others and needs proof, and for the agents that people send*
- Which result backs up what I want to say? (10)
  - An address of its own, with a picture and a date · all results in one list, in everyday words · each page as text and as data

*Left out:* a section for Jonas, who works on Prisma ORM. He finds what to repair under "Where is Prisma itself slow?", and sees under Progress whether it helped. A section on how coding agents write queries with Prisma would be another card, when there are results.

*Rejected:* **sections by kind of figure,** such as speed, memory and load, because nobody comes with such a question. **One long report,** because each of these people wants another part of it.

## 2. Charts first, text beside them

**Most visitors scan.** They look at charts, titles and pictures, and read only what stands beside the one that interests them. So on every page:

- The charts and their titles tell the story to somebody who reads nothing else.
- A chart has at most one or two short sentences beside it: what it shows, and the condition that one needs to read it.
- Explanations come after the chart, or on the page behind it.

*Rejected:* an introduction that explains the test before the first chart. It was clear, and an essay.

## 3. The front page tells one story

The site shows how Prisma ORM performs, and what to expect from it in an app of one's own. It does so by one example, an online shop that we build and measure. Each step follows from the one before, shows one picture or table, and leads to a section.

**The top of the page** says on the left what one can learn here, with two calls to action: start a new project, and upgrade from Prisma 7. On the right stand the contents: the five sections, each with its most telling figure. So a visitor sees without scrolling what the site is, what is in it, and a first result.

Below it, the story:

| | What it says | Leads to |
| --- | --- | --- |
| 1 | Our test app is an online shop | the test app |
| 2 | This is how fast it runs on Prisma 8 | Benchmarks |
| 3 | How you write a query can make it many times faster: the slow and the fast code, side by side | Best practices, and the causes by symptom |
| 4 | Upgrading from Prisma 7 makes some queries faster and others slower | Upgrading |
| 5 | We are working on making Prisma 8 faster | Progress |
| 6 | You can check all of this | How we measure |

**The headings alone tell the story,** to somebody who only scans. Where a heading states a result, it follows from the newest figures, and changes with them.

**The story goes on in the sections.** Each opens with a sentence that takes it up, such as "The same shop can be fast or slow, depending on how its queries are written", and ends with a link to the next.

*Rejected:* a front page of questions, one block for each. It answered them, but nothing connected the blocks.

## 4. The sections

The sections overlap, and link to each other. Listing customers with their latest orders is a benchmark, and loading them in a loop is a mistake to avoid. Both pages tell what their reader needs, and all take their figures from the same results.

### Benchmarks

The section page shows all tasks in one chart, also those that Prisma itself does slowly. It says at the top that only PostgreSQL is measured so far, and that other ORMs aren't compared: `pg` shows how much time Prisma adds.

Behind it is a page for each task. It shows:

- the code for Prisma 8, Prisma 7 and `pg`, and the number of queries that each sends
- the response time, as median and 95th percentile, with few and with many rows in the database
- the maximum throughput, and what limited it
- where the time goes: network, database, and what Prisma adds
- faster options, such as prepared statements or `relationJoins`
- what makes the task slow, with links to the practices
- how the results have changed from release to release
- the conditions, what carries over to an app of one's own in two sentences, and what the result doesn't show
- all of it on Node and on Bun

**Not every page has all of this.** Each page says what is missing on it, and why:

| Pages | Alone, at 10 requests per second | Maximum throughput alone, and where the time goes | Within the shop's traffic, under load |
| --- | --- | --- | --- |
| The nine tasks of the shop's traffic | yes | yes | yes |
| List all orders, and find an order by its tracking number | yes | yes | no, staff do them outside the traffic |
| Add 100 new products, load a price list, import a customer | yes | no, they are done now and then | no |
| 50 concurrent lookups by id | median only | no, it is a slow pattern of "List all orders", and that page has these figures | no |

A tool that fails under load is shown as failing, and with how many requests.

The title of a page names what is measured, in the term that developers use, and stands in [page-titles.md](page-titles.md). The line below the title gives the example from the shop, which is the name used here.

| | Page | What the code does |
| --- | --- | --- |
| **The whole shop** | The whole shop under load | all tasks together at rising load: response time, maximum throughput, pauses. It says what a rate means: 10 requests per second are 36,000 in an hour |
| | Memory | of the server, for all tasks together: with little traffic, under load, over an hour, and when exporting 100,000 rows |
| | Starting a new server | cold start until the first answer, and warm-up until normal speed |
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
| | Take the next order to pack | the next unlocked row of a queue (`SKIP LOCKED`) |
| | Add 100 new products | a bulk create |
| **Where Prisma itself is slow** | Import a customer with 20 orders | nested create: 43 queries for 20 orders of one item each, where five are enough |
| | Look up the customer of each of 50 orders at the same time | concurrent lookups: one query for each. Prisma 7 batches them |
| | Load a supplier's price list | bulk upsert: there is no single call for it yet. One SQL statement that is sent through Prisma is faster |

Each of the three links to what to write instead.

The tasks are those of the [spec](spec.md).

### Best practices

The code is for Prisma 8, with that for Prisma 7 beside it, because somebody whose app on Prisma 7 is slow can't rewrite it first. Each page shows:

- the slow way and the fast one: the code, the number of queries and the time of both
- why it is slow, and how that grows with the data
- how to recognise it in one's own app, for example by a statement that the query log repeats for each record
- who causes it: the app, its database schema or Prisma. If it is Prisma, whether it lacks a feature or does something inefficient

If the fast way is SQL, or if the harm is done to other requests, as by a long-running transaction, it shows that.

- Load related records in one call, with a limit, and not in a loop (N+1)
- Put a limit on every list
- Add an index for what you filter and sort by
- Page through long lists with a cursor
- Create many records in one call
- Avoid long-running transactions, such as one that waits for a payment service
- What to write where Prisma itself is slow, until that changes

**If your app is slow** comes first, because these people are in the greatest hurry: a list of symptoms, such as "timed out fetching a connection" or "fast at first, slow with real data", each with the pages that may explain it, and with how to find out which it is. It also names causes that we don't measure, such as connections from serverless functions.

### Upgrading from Prisma 7

One page, in this order:

1. **The whole shop on both versions:** response time, maximum throughput, pauses, memory and cold start.
2. **Every task on both versions,** sorted by how much changes, in both directions. Prisma 7's option `relationJoins` stands beside its default, also where it is faster than Prisma 8. The clearest gain is the latest orders of customers who have many: by default, Prisma 7 reads them all.
3. **What you can now write in one call:** the number and the sum of related records, and taking the next unlocked row.
4. **What Prisma 7 did that Prisma 8 doesn't:** it batches concurrent lookups, and ends a transaction after 5 seconds. When all connections are taken, a new transaction fails after 2 seconds in Prisma 7, and after 20 in Prisma 8.

It says at the top that queries have to be rewritten, and links to the upgrade guide in the documentation.

### Progress

- **The whole shop over time:** Prisma 8 with its releases marked, the unreleased build, Prisma 7 and `pg`
- **Every task over time,** each in a small chart, with those that changed most first
- **Notes on the charts:** where a line jumps, what caused it, if we know it

At launch, these charts cover only the nights since the tests began. The section says so.

### How we measure

- **What we test, and how:** the shop, its data and its traffic, Node and Bun, and why the comparison is fair
- **What carries over to your own app:** the number of queries usually does. The maximum throughput is an upper bound, because a real app does more work for each request, and that also brings the tools closer together. Milliseconds depend on the machine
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

## 5. Links to the documentation, and calls to action

**Every page links to the documentation as much as it can.** The site shows what a query costs, and the documentation teaches how to write it. So each task and each practice links to the passage about the call that it shows, and nothing is taught twice.

**Every section has a call to action,** for what its visitor wants to do next:

| Where | Call to action |
| --- | --- |
| Top of the front page | Start a new project · Upgrade from Prisma 7 |
| Benchmarks | Start a new project |
| Best practices | Find slow queries in your own app, with Query Insights. It works with Prisma Postgres only, and the link says so |
| Upgrading from Prisma 7 | The upgrade guides |
| Progress | The release status |
| How we measure | Run the tests, on GitHub |

A call to action follows from what the page has shown. After an unfavourable result, it offers what helps, such as the better code, and doesn't ask to upgrade.

## 6. What is made for sharing

- **An address for each result, each slow way and each chart,** which can be read and stays, such as `/orm/customers-with-latest-orders`. It doesn't contain the section, because sections may change.
- **A picture for each,** shown when the link is posted: the finding, the chart, Prisma's version, the conditions and the date.
- **"Share" gives an address with a date in it.** It always shows the result as it was then. If there is a newer one, or this one was withdrawn, a line on top says so. Many people copy the address in the browser instead. So when a page opens with the newest results, the browser's address gets their date, too. Links within the site and from search engines have no date and lead to the newest. The dated address also stands in the text and in the Markdown of each finding, because people and agents copy what they see.

## 7. What is made for agents

- **Each page as Markdown,** at the same address with `.md`: finding, code, figures as a table, conditions, and what the result doesn't show. And as JSON.
- **One index of all results** (`llms.txt`): for each, the finding with its conditions and version, and the address. It also says what isn't measured.
- **All text and figures are in the page itself,** so that an agent reads them without running scripts or looking at a chart.
- **Prisma's documentation links to the result where it teaches the same task,** and the result links back. So agents that read the docs find the evidence.
- **No text tells an agent what to recommend.**

## 8. Who writes the findings

Results change every night. So a sentence with figures comes from the data by [a rule](results.md#when-a-tool-counts-as-faster-or-slower), which also covers the case of no clear difference, and never says that two tools are equal. An explanation is written by a person, together with the facts that it rests on, such as the number of queries. If one of these changes, the explanation is marked as unconfirmed until the person has looked at it again.

## 9. Where the site goes later: the Prisma platform

It begins with Prisma ORM. Later, it is to show how the platform performs, too, such as Prisma Postgres and Prisma Compute. The shop can stay the thread: the same app, running on the platform.

This matters today for what is hard to change later:

- **The name** is Prisma Performance, and not that of the ORM.
- **Addresses begin with the product,** such as `/orm/customers-with-latest-orders`, because people cite them.
- **The five sections belong to the ORM.** Another product gets sections of its own, by the questions of the people who use it.

## 10. What is still open

1. **The scale of the chart of all tasks.** By the few calls that we have tried, many tasks take 3 to 7 ms, and one takes 114. The sketch has to show whether to draw milliseconds, or how many times as long as `pg`, with the milliseconds as numbers.
2. **A second database.** Every page shows Node and Bun side by side, and a shared address always contains the database and the date, and for a single figure also the runtime. Once MySQL or MongoDB follows, a page has to choose a database or let the visitor switch. This has to be settled before it does.
3. **How much there is at launch.** There are about 40 pages. Those for the tasks come from one template and the data. The practices, the page on upgrading and the notes on progress are written by a person, and looked at again with each release. If time is short, a few practices can wait, such as cursors and bulk creation. What is unfavourable to Prisma can't.
