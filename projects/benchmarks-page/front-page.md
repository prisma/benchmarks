*Draft of the text of the front page. The figures are examples from first trials under different conditions, and no results of the nightly tests.*

# Welcome to Prisma Performance

On this site, the team that develops Prisma ORM shows you what performance to expect from an app that uses it, and how to write an app that performs well.

Our results come from an online shop that we built for testing. Every night, we send it the requests that a shop gets: people open products, search, fill their carts and check out. There are three editions of the shop. One uses Prisma 8, which is the current version, one uses Prisma 7, and one uses handwritten SQL without an ORM. We test each on Node.js and on Bun.

We publish all results, including the bad ones, so that you know what you're building on. They also show us what to improve.

## Results: Prisma 8, Prisma 7 and handwritten SQL

With little traffic, the two versions of Prisma are close. At 10 requests per second, half of all responses take less than 3.0 ms on Prisma 8, and less than 2.7 ms on Prisma 7. With more traffic, Prisma 8 falls behind: at 400 requests per second, it takes 1.2 to 1.7 times as long.

With one CPU core for the web server, the shop can handle about 780 requests per second on Prisma 8, 1,410 on Prisma 7, and 2,660 with handwritten SQL. Prisma 8 handles the fewest because it spends the most CPU time on each request.

These figures are for the shop as a whole, on Node.js. For a single query, either version can be the faster one. When customers have 1,000 orders each, loading 50 customers with their latest three takes 5 ms on Prisma 8 and 69 ms on Prisma 7. Looking up the customers of 50 orders at the same time takes 21 ms on Prisma 8 and 6 ms on Prisma 7.

Expect other figures in your own app. It does more work for each request than our shop, so it will handle fewer of them, and in percent, the versions will be closer together.

*[Two charts: response time at rising load, and the most requests per second. Each for Prisma 8, Prisma 7 and handwritten SQL, on Node.js and on Bun.]*

*Prisma 8.0.1 and 7.10.1 · Node.js 24 and Bun · PostgreSQL 18 with 500,000 orders · 1 ms network round trip to the database · 31 December 2026*

## What you'll find on this site

### Benchmarks: how fast Prisma 8 is

If you're choosing a database tool for a new app, start here. See how long common queries take, how the shop does under load, and how much memory it needs. So far, we've only tested with PostgreSQL, and we don't compare Prisma with other ORMs.

- Prisma 8 under load: response time and maximum throughput
- Memory use of a Node.js or Bun server with Prisma
- Nested relations: query speed
- Queries that Prisma itself runs slowly

### Best practices: how to write fast queries

If you're writing queries, or your app is slow, on Prisma 8 or on Prisma 7, look here. For each common mistake, you see the slow code, the fast code, how long both take, and how to find the mistake in your own app.

- Troubleshooting slow queries and timeouts
- Avoiding N+1 queries
- Limiting how many records a query returns
- Adding indexes for filters and sorting

### Upgrading from Prisma 7: what changes in performance

If your app runs on Prisma 7, read this before you decide. Prisma 8 has a new way to write queries, so you'd have to rewrite yours. Some of them will be faster afterwards, some slower.

- Which queries are faster in Prisma 8 than in Prisma 7, and which are slower
- New in Prisma 8: row locks, and sums of related records
- No longer in Prisma 8: batching of lookups by id, and a time limit for transactions

### Progress: how performance changes with each release

If you want to know whether Prisma 8 is getting faster, compare its releases, and the newest build that isn't released yet.

- Throughput and response time of each Prisma 8 release
- Query speed in each Prisma 8 release
- Performance of the newest unreleased Prisma 8 build

### How we measure: check our results or repeat them

If you've seen other numbers, or want to test for yourself, this is how our tests work.

- The test app, its data and the test server
- Why benchmarks disagree about Prisma 7 and Prisma 8
- Running the benchmarks yourself

---

All benchmark results · Each page as Markdown · All results as JSON
