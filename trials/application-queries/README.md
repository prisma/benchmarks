# What apps ask of a database, whichever ORM they use

Researched on 31 December 2026. "Counted" is our own count of source code by text search, which [count.py](count.py) repeats, "published" is somebody else's figure, and "our reading" is our inference. What Prisma 8 can do is from [its docs](https://www.prisma.io/docs/orm/reference/orm-client) for PostgreSQL. We ran none of it. We use this to decide what the test shop of our [planned benchmarks](../../projects/benchmarks-page/spec.md) has to do for its users, whichever tool it is built with. It adds to [the count of 19 Prisma apps](../app-query-patterns/README.md) and [the pitfalls](../prisma-pitfalls/README.md).

## Overall picture

**A count of Prisma 7 apps does hide needs.** Where its client has no call, people write SQL, or read more and compute in JavaScript. In the 19 apps, 15 lock rows or take locks by raw SQL, and in 13 we found a grouped query whose result is then joined to other records in code.

1. **Needs on every stack:** load related records, some with a condition or limit; a count or total for each parent; does a related record exist; page, sort, filter and search; change a value based on its old one; insert or update; lock while changing stock; work in batches; a report by day.
2. **Hard in Prisma 7, with a call in Prisma 8:** sums and averages for each parent, the newest children of each parent without reading all, row locks and queues, and several results of one relation at once.
3. **Common elsewhere, and still without a call in Prisma 8:** bulk upsert, a different new value for each of many rows, a page with its total in one call, filtering by the number of related records, and trees. Window functions need raw SQL, too, but are rare everywhere.
4. **Totals that shoppers see are mostly stored. Those that staff see are often calculated.** That decides which request computes an average.
5. **In the one real shop with published figures, search was the most frequent function** (36%). Those figures are from 1999.

## Needs, on other stacks and in Prisma

We counted 8 Rails apps (Spree, Solidus, Open Food Network, Discourse, Mastodon, Forem, Chatwoot, Redmine) and 8 Django apps (Saleor, Oscar, pretix, Zulip, NetBox, Read the Docs, Paperless-ngx, wger). "R 7, D 7" means 7 uses for every 100 reads in the median Rails and Django app. The commits, the search patterns, the folders left out and what counts as a read are in [count.py](count.py). Reactions are those of the request at Prisma.

| Need | Elsewhere | Prisma 7, and what people write | Prisma 8 |
|---|---|---|---|
| Load related records | Every guide. R 7, D 7 | `include` | `include`, one query |
| Newest child of each parent | A feature of its own in [Laravel](https://laravel.com/docs/12.x/eloquent-relationships#has-one-of-many); an example in [Django's docs](https://docs.djangoproject.com/en/stable/ref/models/expressions/#subquery-expressions) | `take` in `include` (233 calls, 15 apps\*), which reads all children by default. Or SQL | Limit in `include`, `distinctOn` |
| Count, sum or average for each parent | [Django](https://docs.djangoproject.com/en/stable/topics/db/aggregation/) `annotate` (D 3), [Laravel](https://laravel.com/docs/12.x/eloquent-relationships#aggregating-related-models) `withCount`, `withSum` | `_count` only (234 calls, 14 apps\*). For sums: `groupBy`, then a merge in code (58 places, 13 apps) | `count`, `sum`, `avg` in `include`; `combine` for several |
| Sort or filter parents by such a total | Django: the same `annotate` | Sort by count only. Filter: [204 reactions](https://github.com/prisma/orm/issues/8935) | Sort by count. [Sort by sum](https://github.com/prisma/orm/issues/31394) and filter: SQL query builder or raw |
| Does one exist? | R 19 (too high, as it includes lists in memory), D 12 | Read an id (609 places, 17 apps). [121 reactions](https://github.com/prisma/orm/issues/5022) | The same with `first()`; `some` and `exists` as filters |
| Page with total | Built into Rails' pagination packages, Django and Laravel, as two queries | Two calls. [462 reactions](https://github.com/prisma/orm/issues/7550) | Two calls |
| Lock rows, take the next job | R 2, D 0.5, in 15 of the 16 apps. Mastodon locks in Redis instead. Only Chatwoot, Forem, pretix and Zulip skip locked rows | Raw SQL: 491 calls, 15 apps. [146 reactions](https://github.com/prisma/orm/issues/8580) | `forUpdate({ skipLocked: true })` |
| Change a value from its old one | [Django](https://docs.djangoproject.com/en/stable/ref/models/expressions/#f-expressions) `F()` (D 2), Rails `update_all` (R 3) | `increment` (176 places, 16 apps). From another column: SQL | A callback with arithmetic |
| Upsert many | Rails, [Laravel](https://laravel.com/docs/12.x/queries#upserts), [Django](https://docs.djangoproject.com/en/stable/ref/models/querysets/#bulk-create), [Ecto](https://hexdocs.pm/ecto/Ecto.Repo.html#c:insert_all/3) and [Drizzle](https://orm.drizzle.team/docs/guides/upsert) have it. 3 of 8 Django apps use its call, and Zulip does it in raw SQL | Loop or SQL. [621 reactions](https://github.com/prisma/orm/issues/4134) | **None.** Only skipping existing rows |
| Give many rows different values | Django `bulk_update` (7 of 8 apps), [Drizzle's guide](https://orm.drizzle.team/docs/guides/update-many-with-different-value) | Loop or SQL. [191](https://github.com/prisma/orm/issues/8238) and [116](https://github.com/prisma/orm/issues/6862) reactions | **None** |
| Report by day, month | R 2 for grouping | Raw SQL in 14 apps. [435 reactions](https://github.com/prisma/orm/issues/6653) | Query builder, with raw SQL for the date |
| Trees, such as categories | Packages, or recursive SQL | SQL. [334 reactions](https://github.com/prisma/orm/issues/3725) | **None.** Raw SQL |
| Window functions | Django and Ecto have calls. R 0.2, D 0.2 | SQL | **None.** Raw SQL |
| Text search | R 4, D 5, mostly `LIKE` | `contains`; full text in preview | `ilike`; full text with an index |
| Hide deleted records, limit to a tenant | Rails and Laravel: scopes. 7 of 8 Rails apps | Repeated filter (748 places, 13 apps), or an extension. [292 reactions](https://github.com/prisma/orm/issues/3398) | Query fragments, applied by hand |

\* From a parser instead of a text search: these two can be repeated from the [data of the earlier count](../app-query-patterns/calls.json.gz), where the fields are `childTake` and `_count`.

**Prisma 8 lacks some calls that Prisma 7 has:** batching of `findUnique`, filters inside JSON and on lists of values, nested upsert, and sorting groups by their total, which takes its SQL query builder.

## What the raw SQL in the 19 apps is for

We found 3,966 calls (the earlier count had 3,821, by a stricter method), 1,233 of them outside civitai. We sorted them by keywords and read about 180. Locks were sorted reliably, the others roughly. The rest, about half, is mostly plain reads and joins, or SQL that is built elsewhere in the code.

| Purpose | All | Without civitai | Apps |
|---|---:|---:|---:|
| Locks and queues | 12% | **24%** | 15 |
| Updates with a condition, a calculation or inside JSON | 17% | 9% | 11 |
| Reports and totals | 10% | 11% | 14 |
| Bulk upsert, bulk update with different values | 6% | 3% | 9 |
| Window functions, newest of each | 3% | 4% | 10 |
| Checks and administration | 4% | 7% | 14 |

We found no use of TypedSQL. Five apps use Kysely or Knex beside Prisma, and ten extend the client.

## How many foreign keys have no index

**About a quarter of the foreign keys in the 19 Prisma apps have no index: 534 of 2,202 (24%). But the apps rarely load the latest few children of several parents over one of them.** We counted this because a list of customers with their latest orders took [about 17 times as long on Prisma 8 as on Prisma 7](../../projects/benchmarks-page/architecture.md#the-indexes) without that index, in a rough trial. An app that moves from Prisma 7 keeps only the indexes it has: we read that in the code of Prisma 8.0.1, and a real upgrade showed it later.

The share differs widely, from none in two apps to 59%, with a median of 25%. A missing index isn't necessarily a mistake: it can be a decision, for example on a small table, because every index makes writes slower. The code doesn't show which it is.

1,646 have an index in the schema, 4 only in the SQL migrations, and 18 only an index with a `WHERE`, which serves some queries.

**Which of them does an app load as children?** A relation counts once for each app, however often it is loaded.

| Children loaded by `include` or `select` | Relations | Without an index |
|---|---:|---:|
| of several parents, with `take`, as in the trial | 52 | **3** |
| of several parents, with or without `take` | 259 | 30, in 11 apps |
| of one parent or several, with `take` | 100 | 8 |

For one of the three, an index on one of the key's two columns should do. We expect the tables of the other two to be small, but can't see it. Among the 30 are some that can grow, such as the comments of a note. A later upgrade showed that the missing index also slows Prisma 8 for children without `take`. Whether Prisma 8 is then slower than Prisma 7, we can't say.

**How we counted:** [foreign_keys.py](foreign_keys.py) reads the schemas and prints the figures of each app, at the commits in [count.py](count.py). A foreign key is a relation field with `fields:`. It has an index if one begins with its columns, in any order: `@@index`, `@@unique`, `@unique`, `@id` or `@@id`, as a B-tree or hash index. Then it replays the SQL migrations of the 18 apps that have some. The children are from the calls of [the earlier count](../app-query-patterns/README.md), whose code we read again: 1,701 of 1,703 could be followed.

**Limits:**

- **24% is slightly too high.** For 16 of the 534, one of several columns is indexed, and should be enough by itself.
- **We see code, not databases.** An index that somebody created by hand is missing here. The replay finds 1,533 of the 1,591 indexes that it should. The other 58 are in civitai and formbricks, where some tables aren't in the migrations that we read. dub has no migrations.
- **Another 105 have the columns in a later place of an index.** We count them as without, although PostgreSQL 18 can sometimes use such an index.
- **We don't know the size of the tables,** nor how often a call runs. Children that an app loads by a query of their own, in SQL, or through a selection built at run time, aren't in the second table.
- **These apps are large and well kept.** Smaller ones may have fewer indexes.

## What shops need in one request

From the code of [Spree](https://github.com/spree/spree/tree/4d7c62bf57), [Saleor](https://github.com/saleor/saleor/tree/30e96205b5) with [its storefront](https://github.com/saleor/storefront/tree/e6d340a517), and [Bagisto](https://github.com/bagisto/bagisto/tree/e216711132), with [Solidus](https://github.com/solidusio/solidus/tree/1b847ce6b1) and [WooCommerce](https://github.com/woocommerce/woocommerce/tree/e51cc2edb9) for single points.

| Screen or job | Data |
|---|---|
| Product page | Product, pictures, category, attributes, variants with prices and stock; related products; reviews, where the shop has them |
| Category or search | A page of products with lowest price, main picture and stock; the total; the available filters, which Spree caches for 15 minutes |
| Cart | Lines, each with variant, product, picture, price and attributes |
| My orders | 10 orders with lines, variants and products; the total number (Saleor) |
| Checkout | Lock the stock rows, check, change them; create the order with its lines (Saleor, WooCommerce) |
| Customers (staff) | A page of customers, each with number of orders, amount spent and date of the last order (Spree, WooCommerce) |
| Reports (staff) | Sales by day; the customers with most sales, orders or reviews (Bagisto) |

**Is it stored or calculated?**

| | Stored | Calculated on request |
|---|---|---|
| Average rating | WooCommerce and Oscar, recalculated when a review changes. Saleor has a field that is filled from outside, now deprecated | Bagisto, in PHP, from all reviews of the product |
| What a customer spent | Oscar. WooCommerce keeps it with the customer until an order changes | Spree's and WooCommerce's staff lists, in one query. Solidus, from all orders of each customer in the list |
| Units sold | Spree, WooCommerce | |
| Totals of an order, stock | All that we checked | |

Spree, Solidus and Medusa have no reviews in their core. Rails apps store counts, too: all eight use a counter cache somewhere.

## How often it runs

| Source (published) | Figures | Limits |
|---|---|---|
| [An online bookstore](https://cs.brown.edu/~rfonseca/pubs/menasce03hierarchical.pdf), 15 days, about 64,000 function calls a day | Search 36%, product 20%, browse 18%, home 12%, add to cart 5.4%, account 2.4%, pay 1.2% | 1999; robots searched, too, so people searched less |
| An auction site, same paper | Home 21%, search 17%, browse 15%, view 5%, bid 0.1% | 2000 |
| [RetailRocket](https://www.kaggle.com/datasets/retailrocket/ecommerce-dataset), 2.76 million events | Product viewed 96.7%, added to cart 2.5%, bought 0.8% | 2015; no lists or searches |
| [REES46](https://www.kaggle.com/datasets/mkechinov/ecommerce-behavior-data-from-multi-category-store): the 110 million events of October and November 2019, of 285 million until April 2020 | Viewed 94.9%, added to cart 3.6%, bought 1.5% | Two months only, [counted by a third party](https://github.com/reevanzaa/bigdata-ecommerce-demand-forecasting); no lists or searches |
| [Stack Exchange](https://nickcraver.com/blog/2016/02/17/stack-overflow-the-architecture-2016-edition/), one day | 505 million SQL queries for 66 million pages and 209 million requests: 7.6 and 2.4 each (calculated) | 2016; heavy caching |

The three shops agree that shoppers mostly look: adding to the cart is 2.5 to 5.4%, and buying 0.8 to 1.5%. We found no published figures by query, or for the staff's side.

## Limits

- **Text search miscounts:** it counts places and not runs, misses calls built elsewhere, and catches some that aren't database calls. Totals also depend on which folders are left out: another search found 205 uses of `increment` instead of 176, in as many apps. So read the totals as rough. The apps are large and known to us, not a random sample.
- **Smaller counts** for Laravel (4 apps), Drizzle (4), Kysely (2) and Ecto (1) only confirmed the list, and aren't in the script. For SQLAlchemy and jOOQ, we read a few pages of their docs.
- **Not reached:** books, and a paper from 2001 on a large shopping system. We found no study that counts the queries of Rails or Django apps by kind; the known ones look for mistakes. Searches found few articles on workarounds, so that part rests on code and issues.
