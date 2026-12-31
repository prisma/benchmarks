*Draft of the text of the front page. The figures come from different first trials, and from none of the nightly tests.*

# Welcome to Prisma Performance

This site shows you how Prisma ORM performs, and what to expect from it in your own app. To find out, we built an online shop and measure it.

## The shop does what most apps do

People search for products, fill their carts and check out. Staff look up customers and pack orders. Behind it is a PostgreSQL database.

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
