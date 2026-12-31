# What we know about the speed of Prisma 8.0.1 before the new benchmarks

**Prisma 8.0.1 is clearly slower than Prisma 7 on a busy server, and pauses for longer.** At 100 requests per second, the two were about equally fast, with a setting of Node that favours Prisma 8 (see below). Where Prisma 8 loads related records with one query, it can be much faster than Prisma 7.

These are first trials from December 2026, before the benchmarks that the [spec](../../projects/benchmarks-page/spec.md) describes were built. They are recorded here because they shaped its design, and because the unflattering ones shouldn't be lost. They aren't results of the new benchmarks. Versions: Prisma 7.10.1 and 8.0.1, `pg` 8.23.1, Node 24.24.0, PostgreSQL 18.

## On a server under load

| Prisma 8.0.1 | compared with Prisma 7 | compared with `pg` | Source |
|---|---|---|---|
| Maximum throughput | 40 to 55% | 18 to 29% | 1 |
| Median response time at 100 requests per second | 0.9 to 1.0 times | 1.2 to 1.4 times | 1 |
| Median response time at 400 requests per second | 1.2 to 1.7 times | 1.5 to 2.6 times | 1 |
| 95th percentile at 400 requests per second | 1.1 to 1.5 times | 1.4 to 2.2 times | 1 |
| Pauses at 400 requests per second | 7 to 8 a minute, typically of 100 to 140 ms. Prisma 7: 8 to 11, of 40 to 50 ms | `pg`: none | 1, the three long runs |
| CPU time of ten small requests together | 1.5 to 2 times | 3 to 5 times | 2 |
| Load until a new server reaches its normal CPU time | up to 3 minutes, for a checkout. Prisma 7: up to 1 | `pg`: 6 seconds | 3 |

1. [The trial of an API server](../api-server): a small shop, up to nine runs on GitHub Actions runners with six processor models, a round trip of 1 ms to the database, 30 connections. On runners with x64 processors, the app shared its physical core with PostgreSQL or the load generator, so the maximum throughput of all tools is probably too low. A pause is a stretch in which answers took over 30 ms. It includes the time in which the queue empties.
2. [The README of this repository](../../README.md#compare-your-table-with-ours), 14 runs on server processors.
3. [The trial of new servers](../new-servers), on six machines.

**With little traffic, Prisma 8 is slower than this table shows.** All three trials ran Node with `--no-memory-reducer`, which users don't. By default, Node throws away optimised code when a server is quiet, and that costs Prisma 8 most:

- At 5 requests per second, Prisma 8 took 22 and 32% more CPU time with Node's default in two runs, and Prisma 7 took 8% more in one ([README](../../README.md#what-it-doesnt-show)).
- At 10 requests per second with Node's default, the median response time was 3.04 ms in Prisma 8 and 2.69 ms in Prisma 7, in one run of the trial of an API server.

**One request can look different from the whole.** For an order with its customer and items at 400 requests per second, Prisma 8.0.1 had a shorter median than Prisma 7 in all nine runs, such as 2.7 against 3.1 ms, but a longer 95th percentile, such as 9.0 against 5.1 ms.

**The unreleased build is better.** On 31 December, `8.1.0-dev.50` needed 94% of the CPU time of Prisma 7 for the ten small requests together, and between 72 and 113% for each ([the result of that night](https://github.com/prisma/benchmarks/blob/245943b0211670f68c2035e898f0cfdd7fff9ab3/README.md)). That is one night. Its throughput and pauses aren't measured yet.

## One call: 50 customers with their latest 3 orders

All tools returned the same data. In Prisma 8, it is one query:

```ts
await db.orm.public.Customer
  .where((c) => c.id.gt(start)).orderBy((c) => c.id.asc()).limit(50)
  .include('orders', (orders) => orders.orderBy((o) => o.id.desc()).limit(3))
  .all();
```

Prisma 7 sends two, and gets every order of the 50 customers. With its preview option `relationJoins`, it sends one and gets only what it needs:

```ts
await prisma.customer.findMany({
  where: { id: { gt: start } }, orderBy: { id: 'asc' }, take: 50,
  include: { orders: { orderBy: { id: 'desc' }, take: 3 } },
});
```

With `pg`:

```sql
select c.*, latest.orders
from (select * from "Customer" where id > $1 order by id limit 50) c
cross join lateral (select coalesce(json_agg(o), '[]') orders from (
  select * from "Order" where "customerId" = c.id order by id desc limit 3) o) latest
order by c.id
```

| Median in ms | `pg` | Prisma 7 | Prisma 7 with `relationJoins` | Prisma 8 |
|---|---:|---:|---:|---:|
| Index on customer and order id, 5 orders for each customer | 3.3 | 6.6 | 4.0 | 5.0 |
| The same, 1,000 orders | 3.3 | 69 | 4.1 | 4.8 |
| The same as a loop, 5 and 1,000 orders | 132, 130 | 142, 145 | | 146, 145 |
| Index on the customer only, 5 orders | 3.1 | 6.2 | 4.0 | 4.4 |
| The same, 1,000 orders | 10.2 | 62 | 91 | 13.9 |
| The same as a loop, 5 and 1,000 orders | 127, 127 | 133, 133 | | 136, 135 |

- **The orders of each customer lay together on the disk here,** which makes the index on the customer look better than it is for orders that come in over time. In [a later try](../../projects/benchmarks-page/architecture.md#the-indexes) of the same versions, on a shared machine and with orders mixed as in an app, the 50 customers with 1,000 orders each took 36 ms with `pg`, 91 with Prisma 7, 131 with `relationJoins` and 50 with Prisma 8. With the index on customer and order id, `pg`, `relationJoins` and Prisma 8 read only the latest orders, so it hardly matters how they lie: 3 to 6 ms in both. Prisma 7 reads them all with either index, and took 93 ms there and 69 here.
- **The loop** reads the customers, and then the latest 3 orders of each, one query after the other. With the index on customer and order id, it costs more than any difference between the tools. With the index on the customer only and 1,000 orders, `relationJoins` and Prisma 7's default lose about as much against `pg`.
- **By default, Prisma 7 gets slow** as customers order more, because it reads all their orders. With `relationJoins` and the index on customer and order id, it is faster than Prisma 8. With the index on the customer only, `relationJoins` is still faster than Prisma 8 with 5 orders, but the slowest single call with 1,000.
- **Prisma 8 does well here, and still has less throughput** than Prisma 7. We think that this is because a single call mostly waits for the network and the database, while on a busy server, CPU time decides.

*Measured on 31 December 2026 on a 16-core virtual machine that others used at the same time. A proxy delayed the network, so that a query of one row took 2.4 to 2.5 ms. Median of 96 calls, one after the other. The scripts weren't kept.*

## Other calls

These are rougher, from a busy computer with a round trip of about 2.5 ms, and the scripts aren't published.

| Call | Prisma 7 | Prisma 8 | `pg` |
|---|---|---|---|
| Create a customer with 20 orders of one item each, in one call | 44 queries, 112 to 120 ms | 43 queries, 114 ms | 5 queries, 13 to 14 ms |
| The same without items | 5 queries | 4 queries | |
| 50 lookups by id at the same time, after reading 50 orders | 2 queries, 6 ms | 51 queries, 21 ms | |
| Only the latest order of each of 50 customers with 5 orders | `distinct`, by default: 250 rows read, 50 returned. The preview option `nativeDistinct` wasn't tried | `distinctOn`: 50 rows read | |
| Create or update 100 records in a transaction | 102 queries | 102 queries | |

## How these trials shaped the spec

- **Loads of 100, 200 and 400 requests per second:** between 100 and 400, the order of the tools changed.
- **Pauses are a result of their own,** because the median and the 95th percentile hide them.
- **Each request has its own result,** because one figure for all hid opposite results.
- **The time until a server is at normal speed** is measured beside its first answer.
- **The patterns run on small and on large data,** because Prisma 7's default only shows its cost on the large.
