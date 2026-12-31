*Draft of the text of the front page. The figures come from different first trials, and from none of the nightly tests.*

# Prisma Performance

Learn and explore how Prisma ORM performs in a realistic app, under realistic conditions: what makes it fast or slow, whether to upgrade from Prisma 7, and how its performance is improving over time.

Start a new project · Upgrade from Prisma 7

*[Contents, on the right]*

- **How fast it runs:** 780 requests per second on one CPU core
- **What makes it fast or slow:** 146 ms or 5, for the same list
- **Whether to upgrade from Prisma 7:** 5 ms instead of 69, but also 21 instead of 6
- **How it is improving:** CPU time compared with Prisma 7: 150 to 200%, then 94%
- **How we measure:** and how to check it yourself

## Our test app is an online shop

It does what most apps do. People search for products, fill their carts and check out. Staff look up customers and pack orders. Behind it is a PostgreSQL database.

*[What people do, and what the code does]* · About the test app

## This is how fast it runs on Prisma 8

On a quiet server, responses take 3 ms. On a busy one, the shop handles 780 requests per second on one CPU core. With handwritten SQL and no ORM, it handles 2,660.

*[Chart]* · All benchmarks

## How you write a query can make it 30 times faster

This loads 50 customers with their latest orders. In a loop, that takes 51 queries. In one call, it takes one.

*[Slow and fast code: 146 ms, 5 ms]* · All best practices · Find the cause by symptom

## Upgrading from Prisma 7 makes some queries faster and others slower

*[Four queries on both versions]* · Everything that changes

## We are working on making Prisma 8 faster

Prisma 8.0.1 needs more CPU time than Prisma 7. A build that isn't released yet needed about as much.

*[Chart]* · Progress by release

## You can check all of this

Run the tests yourself, or find out why another benchmark says something else.

Run it yourself · Why benchmarks disagree

---

All results · Markdown · JSON
