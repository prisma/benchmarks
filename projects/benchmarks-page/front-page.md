*Draft of the text of the front page. The figures are examples from first trials under different conditions, and no results of the nightly tests.*

# Welcome to Prisma Performance

See how fast an app runs on Prisma ORM, and how to write one that stays fast.

*Measured every night by the team that makes Prisma. Updated 31 December 2026.*

## [Chart] Maximum requests per second

*Bars: handwritten SQL 2,660 · Prisma 7 1,410 · Prisma 8 780*

An online shop on one CPU core. More is better. **Prisma 8 under load →**

## [Chart] Response time as traffic grows

*Lines from 10 to 400 requests per second: handwritten SQL, Prisma 7, Prisma 8*

The two versions of Prisma are close until the server gets busy. **Compare every query →**

## [Chart] One query or 51

*Bars: one call 5 ms · a loop 145 ms*

The same list of 50 customers with their latest orders, written in two ways. **Avoid N+1 queries →**

## Explore

### Benchmarks
How fast common queries are on Prisma 8.
- Under load
- Memory use
- Slow in Prisma itself

### Best practices
Slow code, fast code, and the time of both.
- Find out why your app is slow
- N+1 queries
- Missing indexes

### Upgrading from Prisma 7
What gets faster, and what gets slower.
- Every query on both versions
- New in Prisma 8
- No longer in Prisma 8

### Progress
Whether Prisma gets faster with each release.
- Release by release
- The next release

### How we measure
Check our results, or run the tests yourself.
- The test app
- What the results mean for your app
- Why other benchmarks disagree

---

*Prisma 8.0.1 and 7.10.1 · PostgreSQL 18 · Node.js 24 · Bun. Other databases and ORMs aren't measured.*

All results · Markdown · JSON
