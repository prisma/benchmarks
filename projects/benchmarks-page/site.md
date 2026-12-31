# Outline of the site

A front page introduces the example app, an online shop, and leads to five sections: Benchmarks, Best practices, Upgrading from Prisma 7, Progress, and How we measure. Each section is made for people in one situation, and answers their questions by this app, which has a page of its own.

*It follows from the [brief](brief.md), the [people](people.md) and their [questions](questions.md). The figures are only examples from rough trials with Prisma 8.0.1. The texts of the pages are in [pages/](pages/README.md), which also has the address of each. Where a page and this outline differ in a detail, the page counts.*

## 1. Contents of the site

The numbers in brackets are the [questions](questions.md) that a page answers. Each entry is a page. Only Upgrading and Progress are one page each, and their entries are parts of it, each with an address of its own.

**Welcome to Prisma Performance** · *what the site is, its contents, and the story in six steps*

**The example app** · *for everybody who sees a result and asks what it is about. It stands before the sections, and belongs to none, because all of them rest on it*
- What app is this, and how much of it is like mine? (11)
  - Its screens and those of three other kinds of apps, the queries behind each, what can make them slow, and who causes it · its data · what a real shop has beyond it

**Benchmarks** · *for Nora, who chooses a database tool for a new app, once, and has to defend the choice*
- How fast is an app on Prisma, and how fast would it be without? (1, 3)
  - The whole app under load
  - Memory
  - Starting a new server
  - What Prisma adds to a single call
- Where is Prisma itself slow? (3)
  - Every query on a busy server (the page *The whole app under load*) · nested create: import a customer with 20 orders · concurrent lookups by id: the customer of each order · bulk upsert: load a supplier's price list
- How fast is the part that my app needs? (1, 3)
  - Reading: open a product page · list the products of a category · list my orders · list customers with their latest orders · list customers with what they spent · list all orders · find an order by its tracking number · sales by day
  - Writing: add to cart · check out · take the next order to pack · add 100 new products

**Best practices** · *for Nora while she builds, who doesn't want to rewrite her queries later, and for anybody whose app is slow*
- My app is slow. What is it? (2)
  - If your app is slow: from the symptom to the cause
- How do I write it so that it stays fast? (2)
  - Load related records without a loop (N+1) · put a limit on every list · add an index · page with a cursor · create many records in one call · avoid long-running transactions
  - What to write where Prisma itself is slow

**Upgrading from Prisma 7** · *for Daniel, who keeps an app running, and has to say beforehand what an upgrade will change*
- What gets faster, and what gets slower? (4)
  - The maximum throughput of both versions · every task on both versions
- Do I move now, later, or one route at a time? (4)
  - What follows from the results, for four situations
- What does it mean for my server? (4)
  - The whole app on both versions, and how the difference shrinks with an app's own work
- What do I get for rewriting my queries? (5)
  - What you can now write in one call
- What do I have to watch out for? (4)
  - What Prisma 7 did that Prisma 8 doesn't

**Progress** · *for whoever uses Prisma or may use it, and wants to know whether to update, to wait, or to build on it*
- Is Prisma getting faster? (6)
  - The whole shop, from release to release · every task over time · the build that isn't released yet

**How we measure** · *for Priya, whom others ask for advice, and who won't pass on a claim that falls apart*
- Is this comparison fair? (7)
  - The test conditions · what carries over to your own app, and how to read a result · what we don't measure
- Why does another test say the opposite? (8)
  - Why Prisma 8 was announced as 42% faster, and why other benchmarks find the opposite
- Can I repeat it? (9)
  - Run it yourself

**On every page** · *for Marta, who explains Prisma to others and needs proof, and for the agents that people send*
- Which result backs up what I want to say? (10)
  - An address of its own, with a picture and a date · all results in one list, in everyday words · each page as text and as data

*Left out:* a section for Jonas, who works on Prisma ORM. He finds what to repair under "Where is Prisma itself slow?", and sees under Progress whether it helped. A section on how coding agents write queries with Prisma would be another card, when there are results.

*Rejected:* **the example app under How we measure.** Until 31 December, it stood there, together with the server and the rules of the test. Only those go there who doubt a result, and Nora, who wants to understand one, never did. **A sixth section for it.** A section answers what somebody came for, and nobody comes for our shop. **Sections by kind of figure,** such as speed, memory and load, because nobody comes with such a question. **One long report,** because each of these people wants another part of it.

## 2. Charts first, text beside them

**Most visitors scan.** They look at charts, titles and pictures, and read only what stands beside the one that interests them. So on every page:

- The charts and their titles tell the story to somebody who reads nothing else.
- A chart has at most one or two short sentences beside it: what it shows, and the condition that one needs to read it.
- Explanations come after the chart, or on the page behind it.

*Rejected:* an introduction that explains the test before the first chart. It was clear, and an essay.

**Every page opens with a promise, and its first picture keeps it.** The first line says what the visitor gets, such as "Load a list with the latest few records of each row, in one query that stays fast as they add up". It names neither the test nor the contents of the page. Somebody who sees only this line and the picture below it has the answer. Then follow one or two things to do.

**A result says what a developer couldn't have told us without measuring.** That 51 queries take longer than one is no result. What the code doesn't show is one: that the same call is fast or slow by its index, its version, the amount of data or the load, and that a single call sends 43 queries. Such results lead a page. **The same example comes back only where it says something new.** The customers with their latest orders are for the index, the orders with their customer for lookups that run at the same time, and the import for a call that sends many queries. Sums that anybody can do, and advice that every developer knows, have no chart, however large the difference is.

**Why before how much.** Before a page shows what something costs, it says why it costs anything, and what the visitor's users would notice: a sentence, correct for PostgreSQL and for what each version of Prisma does. A reason that we haven't measured is told as the general mechanism that it is, and not as a result of ours. Without it, the queries are a list, and nobody has a reason to open one.

**The promise of the whole site is that its results hold for an app like the visitor's,** because they come from a realistic app under realistic conditions. So each task names the same pattern in other apps, and says what carries over.

**A page goes online when its first picture has figures.** Until then, its section names it as coming, without a link, because an empty table breaks the promise more than a missing page.

## 3. The front page tells one story

The site shows how Prisma ORM performs, and what to expect from it in an app of one's own. It does so by one example, an online shop that we build and measure. Each step follows from the one before, shows one picture or table, and leads to a section.

**The top of the page** says on the left what one gets here, with two calls to action: start a new project, and see what changes from Prisma 7. On the right stands the first answer to Nora's question: the response time of a small shop server under a steady load, for Prisma 8, Prisma 7 and SQL. Once the shop has results, the times of its eight requests take that place.

*Rejected:* the list whose time depends on its index. It is the most dramatic result, but it concerns only apps that come from Prisma 7 without an index on the relation. It stands further down.

*Rejected:* one call against a loop. The difference was the largest that we had, and every developer can work it out. *Rejected:* the contents on the right, with a figure for each section. Out of their context, the figures said nothing, and a menu proves nothing.

Below it, the story:

| | What it says | Leads to |
| --- | --- | --- |
| 1 | You will find your own queries in the example app: four kinds of screens, each with its example from the shop. No shares and no conditions | the example app |
| 2 | This is what to expect from Prisma 8: a busy server answers about half as many requests as on Prisma 7, and the difference shrinks with one's own code. The pauses, too | Benchmarks |
| 3 | What the code doesn't show can cost most. Today: a single Prisma call that sends 43 queries | the practice about N+1, Best practices, and the causes by symptom |
| 4 | Upgrading from Prisma 7 means rewriting the queries, and three defaults change: lookups that run at the same time, long transactions, and waiting for a connection | Upgrading |
| 5 | We are working on making Prisma 8 faster | Progress |
| 6 | You can check all of this | How we measure |

**The front page introduces the app and no more.** The opening is true on the day it is read: until the app runs, it says that we are building it, that its results will hold for the visitor's app, and that smaller trials stand in for it. What each request does, how often it comes and on how much data stands on the app's own page. So the story gets to its first result sooner.

**The headings alone tell the story,** to somebody who only scans. Where a heading states a result, it follows from the newest figures, and changes with them.

**The story goes on in the sections.** Each opens with what its visitor gets for their own app, shows it by the shop, and ends with a link to the next.

*Rejected:* a front page of questions, one block for each. It answered them, but nothing connected the blocks.

## 4. The example app and the sections

The sections overlap, and link to each other. Listing customers with their latest orders is a benchmark, and loading them by hidden N+1 queries is a mistake to avoid. Both pages tell what their reader needs, and all take their figures from the same results.

### The example app

One page, which comes first in the navigation of every page. **It is there so that visitors recognize their own app in the shop.** Afterwards, they know which of its queries their app has, too, which of them may get slow, and who causes that.

| | What it shows | Why |
| --- | --- | --- |
| 1 | **The shop's screens** and how shoppers and staff move between them, as the way in. Then each screen with the queries that it relies on, also those of the staff that come now and then. For each query: what one sees, the code that loads it, **why it costs something**, the kind of query in the words of any app ("the latest related records of each row"), its result, and the way to its page | It goes from what everybody knows, a page of a shop, to the code and to what that costs. A visitor sees which of their own requests to worry about, before any figure. **The kind of query leads, by its plain name ("A page of a list, with the total"). The term that people search for stands beside it ("Pagination with total count"), and the shop's example follows.** All names stand in one list, in [pages/](pages/README.md#the-tree). The screens are drawings, because the shop has no user interface, and the page says so |
| 2 | **The same map for a hotel booking, a content site, a project tool and an analytics dashboard,** chosen by a switch. Each request there has the same query in truth, and not only a similar name. Where an app has none, its place stays empty. The code and the figures stay those of the shop | Most visitors don't build a shop. The map does the translation, so the text needn't |
| 3 | **Its data,** as a picture: customers, carts, orders, items and products, how they are related, and how many there are | "50 customers with their latest three orders" says nothing without it. It goes with all code on the site |
| 4 | **What a real shop has beyond it,** such as product variants, a web framework or the rendering of pages, and where its requests come from: shops and other apps built with many tools | It keeps the promise of a realistic app honest. The shares are our choice, and the page says so once it shows them |

It ends with the way to the results of the visitor's queries, and with the code of the shop on GitHub.

**The signs on the map follow from causes, and not from what could happen in general.** There are three, for the call as the shop writes it on Prisma 8: *Prisma* lacks a call, or sends more queries than it needs · it gets slower with your *data*, with any tool · it gets slow without a condition, which the map names (*if*). The condition speaks of rows and records, so that it holds in every app, and names the version where the two differ. **No sign says "fast",** because that reads as a result. A request with a measured time looks different from one that is only expected. So a request that Prisma 8 does well has no warning, and one that Prisma itself makes slow has the strongest. The open request lists what can make it slow, and each line begins with the cause: your code, your schema, your network, Prisma 7, Prisma 8, both, or any tool. Below it, a line says what the app's users would notice. A sentence such as "an ORM may" helps nobody.

**The shares of the requests** are planned, and are those of the shop. They are off the page until the [spec](spec.md) has them for the eight tasks. Then they stand on the app's map only, and never beside a result from a trial. The amounts of data beside a result are those on which it was measured.

**The map says where the shop ends,** on the screen of the app where somebody would look for it: a hotel sees "Rooms that are free between two dates" on its list of rooms, as not in the shop. That most of its queries have no result yet, it says once, at the top, and not at each.

*Rejected:* a "you" or examples from other apps in every sentence. The first readers with other apps were led by the kind of query, and stopped at the shop's words. *Rejected:* ordering the page by request. Two of the staff's screens rely on several queries, and a list of 14 requests gives no picture of an app.

**Until the shop runs, the page says so first,** and which parts exist. What is planned is called planned.

**What stands here, and what under test conditions:** a fact that would be true of the shop if nobody measured it stands here, such as who does what, how often, and on how much data. What we do to measure it stands there: the server, the versions, the loads that we send, the network, and what keeps the comparison fair.

**From a query to the app and back.** Each page of a task has a line above its opening. It says first by which shape one knows the query, such as "Any list that shows the newest few things of each entry", and then its name in the shop, with a small picture of the screen: "In our example shop: Look through customers". It leads to its place on the app's page, and that place leads back to the results. A practice says which request of the shop it is shown by, and leads to it. So does each row of a chart that lists tasks.

### Where the site introduces things

An answer [introduces what it takes for granted](questions.md#what-holds-for-every-answer). Many visitors arrive in the middle, so most of it has to stand on every page, in a few words:

| What | Where |
| --- | --- |
| The app | Its page. In a word on every page: "our example shop" at the first mention, with a link |
| Who makes the site | At the foot of every page |
| What Prisma ORM is, and which version is the current one | At the foot of every page, with a link to the documentation |
| Why SQL stands beside each result | The charts call it "SQL without an ORM". The foot of every page says that it shows how fast the same work can be |
| How to read a figure | The chart names its figure in full, such as "median response time", and links to a part of *What the results mean for your app* that explains the five terms by one result |
| Which kind of measurement it is | In [the sign](#the-sign-under-each-chart) under each chart |
| Names in the code | On the page of a task, in a line. What `db` is, the documentation says that the page links to |

### The sign under each chart

Each chart has a sign: a small picture and a few words that say what was measured, such as "Trial: single calls, 1,000 orders for each customer". A click opens the conditions. **It is the one place for them on all pages.** So the text can stay short, and nobody takes one kind of figure for another. There are four kinds:

| Sign | What it stands for |
| --- | --- |
| Trial, not the shop: single calls | One call after the other, without a server |
| Trial, not the shop: a small web server under load | The trial with ten kinds of requests |
| Nightly test: ten requests of a small shop | CPU time only, every night |
| The shop, every night | The example app. When its figures arrive, its sign replaces the others |

A condition stands in the chart itself or in its caption, and not only behind the click, if the result would turn round without it, such as the number of orders, or `relationJoins`.

**When there is no fresh result,** the place of the figure says why:

| What happened | What stands there |
| --- | --- |
| Not measured so far | "Not measured yet" |
| The test failed that night | The last result, with its date |
| The tool returned wrong data, or its requests failed | That it did, in place of the figure, as a result of the tool |

### Results that always have the same places

Some results are easy to lose when each page is written with care for its own subject, above all the unflattering ones. So their places are fixed. The wording follows the newest figures. If a result turns, the places stay.

| Result | Where it stands |
| --- | --- |
| **How many requests a server answers at most on Prisma 8, compared with Prisma 7.** So far, 40 to 55% | In the heading of the step after the example app on the front page, with the condition that the server has almost no code of its own · as the first chart of Upgrading · first under "Where is Prisma itself slow?" · on *The whole app under load*, with prepared queries as what helps |
| **Prisma 7 with `relationJoins`** | Wherever Prisma 7 appears with its default for the latest related records of many, in the same chart or its caption, also with few orders, where it is faster than Prisma 8, too |
| **That a maximum is a ceiling,** and that a real app answers fewer, because it has code of its own | In the chart itself: the figures for an app with 1 and 5 ms of its own code stand beside the maximum |
| **What Prisma 7 does by default and Prisma 8 doesn't:** batching, the time limit of transactions, the short wait for a connection | On the front page, in the step on upgrading · on Upgrading, right after the decision |
| **Without an index on the relation, a list with the latest few of each takes 19 times as long on Prisma 8 as on Prisma 7** (693 against 36 ms). An upgrade adds no index, and a new app has it. The cause is the schema, and Prisma 8's query. The column that sorts makes the index better still | As the strong warning on *Upgrading*: in the opening, in the chart of single calls and under "When to move" · on the front page · as the first result of the page of this query · on the app's page |
| **Our own announcement of 42% more requests** | By name under the throughput chart of the front page and of Upgrading, where the doubt arises, with the link to *Why benchmarks disagree*. That page names its reasons, prepared queries among them, and says that nobody has measured how much comes from which |
| **What a server costs with little traffic, and until it is warm** | On *Upgrading*, beside the results under load, with their conditions. In full on *The whole app under load* and *Server startup* |
| **Queries that Prisma itself multiplies,** such as the nested create | On their own pages, on the app's page with their time, on the practice about N+1, and with SQL beside them wherever they are compared |

**An unfavourable result doesn't leave a page because something is wrong with it.** If its condition is missing, the condition is added. If its source is missing, that is said, and it waits for the next measurement, as a favourable one does.

**After an unfavourable result, the page offers what helps,** and no upgrade. On Upgrading, the first button leads to the decision, and the guides stand in it, each for the app that it suits.

### Benchmarks

The section page shows all tasks in one chart, also those that Prisma itself does slowly. Beside the name of each stands in a few words why it costs something, such as "a limit for each customer, and not for the list", so that somebody can choose without knowing the terms. It says at the top that only PostgreSQL is measured so far, and that other ORMs aren't compared: `pg` shows how much time Prisma adds.

Behind it is a page for each task. **It answers Nora's question for this query: will it be fast enough in my app?** What stands on it, by rank:

| | What | Which question it answers |
| --- | --- | --- |
| 1 | Its place in the shop, in a line | What is this for? |
| 2 | **Why it costs something,** in a sentence or two of the opening: what makes it hard for a database or an ORM, and what happens as the data or the traffic grows | Why should I care? |
| 3 | **Response time,** as median and 95th percentile, for Prisma 8, Prisma 7 and SQL, with the number of queries. Three views of one chart: with more data, with more requests per second up to the maximum, and on Bun beside Node. The view that proves the opening line shows first | How fast is it, also when customers come, and in two years? |
| 4 | The code of the three | How do I write it? |
| 5 | What makes it slow, with the time of each and a link to the practice. Where Prisma causes it, what to write instead | What do I have to avoid? |
| 6 | The same query in the visitor's app: measured for our network round trip, and worked out for a shorter and a longer one | What do I have to expect? |
| 7 | Behind a click or on a page of its own: where the time goes, faster options such as prepared queries, the results by release | Why? |

A view without figures stays in its place and says "Not measured yet", because the visitor should see that the question has an answer to come. The first view must have figures.

**Not every page has all of this.** Each page says what is missing on it, and why:

| Pages | Alone, at 10 requests per second | Maximum throughput alone, and where the time goes | Within the shop's traffic, under load |
| --- | --- | --- | --- |
| The eight tasks of the shop's traffic | yes | yes | yes |
| List all orders, and find an order by its tracking number | yes | yes | no, staff do them outside the traffic |
| Add 100 new products, load a price list, import a customer, sales by day | yes | no, they are done now and then | no |
| 50 concurrent lookups by id | median only | no, it is a slow pattern of "List all orders", and that page has these figures | no |

A tool that fails under load is shown as failing, and with how many requests.

The title of a page names what is measured, in the term that developers use, and stands in [page-titles.md](page-titles.md). The line below the title gives the example from the shop, which is the name used here.

| | Page | What the code does |
| --- | --- | --- |
| **The whole shop** | The whole app under load | all tasks together at rising load: response time, maximum throughput, pauses. It says what a rate means: 10 requests per second are 36,000 in an hour |
| | Memory | of the server, for all tasks together: with little traffic, under load, over an hour, and when exporting 100,000 rows |
| | Starting a new server | cold start until the first answer, and warm-up until normal speed |
| | What Prisma adds to a single call | twelve kinds of call without a web server, from reading one row to 5,000 |
| **Reading** | Open a product page | one record with several relations |
| | List the products of a category | a page of a list, with the total number |
| | List my orders | a list with relations on two levels |
| | List customers with their latest orders | the latest related records of each row |
| | List customers with what they spent | the number and the sum of related records |
| | List all orders | a list with one related record each |
| | Find an order by its tracking number | a lookup by an indexed column |
| | Sales by day | totals grouped by day, for which the ORM has no call |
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

- Find N+1 queries where the code doesn't show them: behind a function, in a resolver, or sent by Prisma itself. The page is there to find them, and not to teach that a loop is slow
- Put a limit on every list
- Add an index for what you filter and sort by
- Page through long lists with a cursor
- Create many records in one call
- Avoid long-running transactions, such as one that waits for a payment service
- What to write where Prisma itself is slow, until that changes

**If your app is slow** has a page of its own, and the first link at the top of the section leads there, because these people are in the greatest hurry. It is a list of symptoms, such as "timed out fetching a connection" or "fast at first, slow with real data", each with the pages that may explain it, and with how to find out which it is. It also names causes that we don't measure, such as connections from serverless functions.

### Upgrading from Prisma 7

One page, in this order:

1. **The maximum throughput of both versions,** also with 1 and 5 ms of an app's own code, and beside it **every task on both versions,** sorted by how much changes. These two charts show what an app loses and gains, so they come first. Prisma 7's option `relationJoins` stands beside its default, also where it is faster than Prisma 8.
2. **Now, later, or one route at a time:** what follows from the results for apps in different situations, and how long Prisma 7 is supported. This is what Daniel came for, so it follows at once. Several rows can apply to one app, and each says for which it holds. Each leads to what helps, which may be a setting in Prisma 7, or prepared queries.
3. **What Prisma 7 did that Prisma 8 doesn't.** It can hurt in production, and nobody looks for it, so it follows next: Prisma 7 batches concurrent lookups, ends a transaction after 5 seconds, and lets a new one fail after 2 seconds without a connection. In Prisma 8, that is after 20.
4. **What it means for his server:** response time and pauses under load, a quiet server, and a new one. Memory and cold start.
5. **What you can now write in one call:** the sum of related records, and taking the next unlocked row.

It says at the top that queries have to be rewritten, and links to the upgrade guide in the documentation.

### Progress

**It opens with one chart of the whole app, night by night,** with a line each for the last release of Prisma 8, its unreleased build, Prisma 7 and SQL, and the days of the releases marked. Switches: maximum throughput, response time, CPU time, and Node or Bun. A sentence above it says what has changed since the last release, or that nothing has.

Then:

- **Every task over time,** each in a small chart with the same four lines, those that changed most first
- **What caused a jump,** as a short note on the chart, if we know it
- **What the next release will bring,** if the unreleased build is clearly different: which tasks, and by how much
- **A plan for those who wait:** where the releases are announced, and how to try the unreleased build on their own queries

A change within the usual ups and downs isn't called progress. In the first weeks, the charts are short: they show the nights that exist, and an empty stretch up to the first release, and say when the tests began. Until the app runs, the chart shows CPU time from the present nightly test, and the other switches say "Not measured yet".

### How we measure

- **The test conditions:** the server, Node and Bun, the versions, the loads, the network, and why the comparison is fair. What the shop is and does stands on [the app's page](#the-example-app)
- **What carries over to your own app, and how to read a result:** a rule, worked through once with our figures: the queries that wait for each other times your network round trip, plus the database, plus what Prisma adds, plus your own code. And the same for a busy server, in CPU time. The number of queries usually carries over. The maximum throughput is an upper bound, because a real app does more work for each request, and that also brings the tools closer together. Milliseconds depend on the machine
- **Why benchmarks disagree:** it begins with our own announcement that Prisma 8 answers 42% more requests, and why this site finds fewer. Then the conditions that change the outcome, with our results for those that we vary
- **Run it yourself:** the command, what it needs, and how close the results should be to ours
- **What we don't measure:** other databases so far, other ORMs, and connections from serverless functions

### How people move through it

| Who | Way |
| --- | --- |
| **Nora,** choosing | Front page → the example app, where she finds the request that is like her heaviest → list customers with their latest orders → the whole app under load → load related records in one call |
| **Nora,** from a search | A single result → "In our example shop" → the example app → the next request that her app has, too |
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
| Top of the front page | Start a new project · See what changes from Prisma 7. The guides follow there, after the results |
| Benchmarks | Start a new project |
| Best practices | Find slow queries in your own app, with Query Insights. It works with Prisma Postgres only, and the link says so |
| Upgrading from Prisma 7 | Decide: now, later, or one route at a time. The guides stand in the decision |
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

Results change every night. So a sentence with figures comes from the data by a rule, which also has words for "about the same", and says from which difference on it isn't. An explanation is written by a person, together with the facts that it rests on, such as the number of queries. If one of these changes, the explanation is marked as unconfirmed until the person has looked at it again.

## 9. Where the site goes later: the Prisma platform

It begins with Prisma ORM. Later, it is to show how the platform performs, too, such as Prisma Postgres and Prisma Compute. The shop can stay the thread: the same app, running on the platform. That is one more reason for its page to belong to no section.

This matters today for what is hard to change later:

- **The name** has to fit the platform, too. So far, we work with "Prisma Performance".
- **Addresses begin with the product,** such as `/orm/customers-with-latest-orders`, because people cite them. The example app belongs to the whole site: `/example-app`.
- **The five sections belong to the ORM.** Another product gets sections of its own, by the questions of the people who use it.

## 10. What is still open

For Will, before launch: the name and the address of the site, and where links to the old results lead.

1. **The scale of the chart of all tasks.** By the few calls that we have tried, many tasks take 3 to 7 ms, and one takes 114. The sketch has to show whether to draw milliseconds, or how many times as long as `pg`, with the milliseconds as numbers.
2. **A second database.** Every page shows Node and Bun side by side, and a shared address always contains the database and the date, and for a single figure also the runtime. Once MySQL or MongoDB follows, a page has to choose a database or let the visitor switch. This has to be settled before it does.
3. **How much there is at launch.** There are about 40 pages. Those for the tasks come from one template and the data. The practices, the page on upgrading and the notes on progress are written by a person, and looked at again with each release. If time is short, a few practices can wait, such as cursors and bulk creation. What is unfavourable to Prisma can't.
