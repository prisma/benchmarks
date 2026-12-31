*Draft of the text of the front page. It is being revised. The figures are examples from first trials, and no results of the nightly tests.*

# Welcome to Prisma Performance

On this site, you can see how fast an app runs when it's built with Prisma ORM, and learn how to write one that runs fast. We're the team that develops Prisma.

To measure it, we built a test app: an online shop that does what most apps do. It lists and searches records, loads related data, and saves changes in transactions. Every night, we run it on a server with one CPU core and a PostgreSQL database with 500,000 orders, and send it more and more requests until it can't handle any more. If your app makes similar queries under similar conditions, it should perform similarly.

We publish every result, also where Prisma is slow. You should know that before you build on it, and it tells us what to improve.

## Results

**Prisma 8 handles about half as many requests per second as Prisma 7, and about a quarter as many as plain SQL,** because each request takes it more CPU time. With only a few requests per second, the difference is small: a typical response takes 3.0 ms with Prisma 8 and 2.7 ms with Prisma 7.

*[Two charts: maximum requests per second, and response time with 10 requests per second. Each for Prisma 8, Prisma 7 and plain SQL.]*

*Prisma 8.0.1 · 31 December 2026 · PostgreSQL 18 · Node 24 · 1 ms to the database and back*

## Where to go from here

### Benchmarks

You're choosing a database tool for a new app, and want to know how fast the app will be with Prisma.

- Prisma 8 under load
- Speed of common queries
- Memory use
- Overhead of Prisma compared with the pg driver

### Best practices

You're writing queries with Prisma, and want them to stay fast as your data grows. Or your app is slow, and you're looking for the cause.

- Troubleshooting slow queries and timeouts
- Avoiding N+1 queries
- Limiting how many records a query returns
- Adding indexes

### Upgrading from Prisma 7

Your app runs on Prisma 7, and you want to know what gets faster or slower before you rewrite your queries for Prisma 8.

- Throughput under load
- Which queries are faster, and which are slower
- Batching and transaction timeout: what Prisma 8 no longer does

### Progress

You want to know whether Prisma is getting faster.

- Results of each Prisma 8 release
- Results of the next release, before it's out

### How we measure

You want to check our results, repeat them, or find out why another benchmark says something else.

- The test app, its data and the test server
- Why benchmarks disagree about Prisma 7 and Prisma 8
- Running the benchmarks yourself

---

So far, we measure Prisma with PostgreSQL only. We don't compare it with other ORMs.

All benchmark results · This page as Markdown · Results as JSON
