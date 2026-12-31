---
address: /example-app
section: none. First in the navigation, as "The example app"
search-title: "The example app: an online shop with the queries that most apps have"
for: Everybody who sees a result and asks what it is about, whatever app they build. Nora and Daniel first
question: 11
promise: You recognize the queries of your own app, and know which of them may get slow, under which condition, and who causes it
missing: The shop. Its server has the list of customers, the checkout, and a product without pictures and reviews. The rest of the code is a draft from spec.md, and so are the shares and the number of records. It has no user interface, so the screens are drawings
---

# What the example app shares with yours

**Find the queries of your own app, and see which may get slow, and whose fault that is.**

We chose an online shop, because it has so many of them: lists, searches, changes, a queue. Pick the kind of app that is closest to yours, or look only at the kinds of query. Then open a request.

We are still building the shop. So far, its server can list customers and check out. The other code is a draft, and the screens are drawings. Two queries have results, from trials: [a list with the latest few of each](#customers), and [a new record with two levels below it](#import).

<!-- actions -->

- [Look up a query](orm/benchmarks.md)
- [See the code on GitHub ↗](https://github.com/prisma/benchmarks)

<!-- /actions -->

<!-- map: the screens of one app at a time, chosen by a switch with the names of the last five columns. A screen that an app doesn't have at all, with a dash in bold place, isn't drawn. Shows first: Online shop. A row in bold is a screen, and the rows below it are its requests, each of which opens. The kind of query stands with the name of the request, in all apps. A dash means that this app has nothing with the same query: its place stays empty. A row "Not in the shop" names what such an app has on this screen and the shop hasn't. It stands on the screen without a sign, and doesn't open. Ways: Category and Search lead to Product, Product to Cart, Cart to My orders, Customers and Orders to each other. The first five screens belong to the first group of people, the others to the second. Signs, number of queries and shares come from the table at the end. The legend stands above the map. A request with a result (column "Result") looks different from one that is only expected. The shares are shown for the online shop only -->

**What we expect on Prisma 8**

| Sign | |
| --- | --- |
| Prisma | Prisma lacks a call, or sends more queries than it needs |
| Data | Gets slower as your data grows, with any tool |
| If | Gets slow without the condition that stands with it |

**The screens of your kind of app**

| Kind of query | Online shop | Hotel booking | Content site | Project tool | Analytics dashboard |
| --- | --- | --- | --- | --- | --- |
| **Who** | **Shoppers, staff** | **Guests, staff** | **Readers, editors** | **Team, managers** | **Users, admins** |
| | **Category** | **Rooms by feature** | **Tag** | **Label** | – |
| [A page of a list, with the total](#category) · Pagination with total count | Browse a category | Browse the rooms with a balcony | Browse the articles with a tag | Browse the tasks with a label | – |
| *Not in the shop* | – | Rooms that are free between two dates | – | Tasks in a period | – |
| | **Search** | **Search** | **Search** | **Search** | **Events** |
| [A search by a word, with a filter](#search) · Text search with a filter | Search for a product, up to a price | Search for a room, up to a price | Search for an article, since a date | Search for a task, due by a date | Search the events of a period, with a word in them |
| | **Product** | **Room** | **Article** | **Task** | **Event** |
| [One record and what belongs to it](#product) · One record with relations | Open a product | Open a room, with its reviews | Open an article, with its comments | Open a task, with its comments | Open an event, with its comments |
| *Not in the shop* | Sizes with a stock of their own | – | Replies to replies | – | – |
| | **Cart** | **Selection** | **Reading list** | **Hours of this week** | – |
| [Check, save, and show the result](#cart) · Upsert between two reads | Add to the cart | Choose a night | Put an article on the list, with a note | Enter hours for a task | – |
| [Several changes that belong together](#checkout) · Transaction with several writes | Check out | Book, and reduce the free rooms of each night | – | Turn them into a timesheet, and reduce the hours left for each task | – |
| | **My orders** | **My trips** | **My reading lists** | **My timesheets** | – |
| [A list on two levels](#my-orders) · Nested relations | Look at my orders | Look at my trips | Look at my lists | Look at my timesheets | – |
| | **Customers** | **Guests** | **Authors** | **People** | **Projects** |
| [A list with the latest few of each](#customers) · Latest related records of each row | Look through customers | Look through guests, with their latest bookings | Look through authors, with their latest articles | Look through people, with their latest timesheets | Look through projects, with their latest events |
| [A list with totals for each](#spent) · Counts and sums of related records | See what customers spent | See what guests spent | Look through authors, with the views of their articles added up | Look through people, with the hours of their timesheets added up | Look through projects, with the number of their events |
| [A new record with two levels below it](#import) · Nested create | Import a customer | Import a guest with old bookings and their nights | Import an author with old articles and their comments | Import a person with old timesheets and their entries | – |
| | **Orders** | **Bookings** | **Desk** | **Approvals** | **Reports** |
| [The next job in a queue](#pack) · Job queue with row locks | Take the next order to pack | Take the next booking to confirm | Take the next comment to check | Take the next timesheet to approve | Take the next export to run |
| [A list with one related record each](#all-orders) · List with a to-one relation | Page through all orders | Page through all bookings | Page through all comments | Page through all timesheets | Page through all events, each with its user |
| [One record by a code or a slug](#find) · Lookup by an indexed column | Find an order by its tracking number | Find a booking by its number | Find an article by its slug | Find a task by its number | Find an event by its external id |
| [Totals by day, for a chart](#by-day) · Totals grouped by day | See the sales by day | See the bookings by day | See the comments by day | See the hours by day | See the events by day |
| | **Products** | **Prices** | **Articles** | **Tasks** | **Incoming events** |
| [Many new records at once](#new-products) · Bulk create | Add 100 products | Add the prices of 100 nights | Add 100 articles | Add 100 tasks from a template | Store 100 events that came in |
| [Many records, some new and some not](#price-list) · Bulk upsert | Load a price list | Load the new prices of a season | Update articles from a feed | Update tasks from a spreadsheet | Update the users from another system |

<!-- /map -->

**Prisma 7 differs in two ways:** by default, it sends one more query for each relation that it loads. And you have to declare the index of each relation, or the database searches whole tables. In a new app, Prisma 8 creates it. An upgrade adds none.

<!-- walk: one request at a time, opened from the map. The plain name of the kind of query is the heading, in all apps. The term stands beside it, with the link to its page, and then the name of the request in the chosen app. The line that begins with "Your users" says what they notice. Then the screen, the code, and the work of the database from the table at the end. The numbers name what one sees on the screen, and the comments in the code name the lines that load it. The comments aren't shown. The list below the code says what can make this query slow. The word in bold is the cause, and has the same look on all requests. It speaks of rows and records, so that it holds in every app. Only the line in front of the code speaks of the shop. Shows first: Look through customers, because it has a result -->

<!-- part: category -->

### A page of a list, with the total

[Pagination with total count](orm/products-of-a-category.md). In the shop, this is *Browse a category*: 20 products, which can be in several categories, each with its main picture (1), and how many there are (2).

```ts
const inCategory = db.orm.public.Product
  .where((p) => p.categories.some((c) => c.id.eq(categoryId)));
await inCategory
  .orderBy((p) => p.id.asc())                        // 1
  .limit(20)                                         // 1
  .include('pictures', (pictures) =>                 // 1
    pictures.where({ main: true }))                  // 1
  .all();
await inCategory.aggregate((a) => ({ total: a.count() })); // 2
```

- **Any tool:** for the list, the database can stop after 20 rows. For the total, it has to go through all that match.

Your users wait longer for the total than for the list.

<!-- part: search -->

### A search by a word, with a filter

[Text search with a filter](orm/product-search.md). In the shop, this is *Search for a product*: a word in the name (1), a price range (2), 20 products (3), and how many there are (4).

```ts
const hits = db.orm.public.Product
  .where((p) => p.name.ilike(`%${word}%`))           // 1
  .where((p) => p.priceCents.gte(min))               // 2
  .where((p) => p.priceCents.lte(max));              // 2
await hits
  .orderBy((p) => p.id.asc())                        // 3
  .limit(20)                                         // 3
  .include('pictures', (pictures) =>                 // 3
    pictures.where({ main: true }))                  // 3
  .all();
await hits.aggregate((a) => ({ total: a.count() })); // 4
```

- **Any tool:** for the total, the database has to find every hit.
- **Your schema:** an ordinary index doesn't find a word inside a text. Without a trigram index, the database reads every row (a sequential scan).

Your users notice it with each search, and most in a large table.

<!-- part: product -->

### One record and what belongs to it

[One record with relations](orm/product-page.md). In the shop, this is *Open a product*: a product (1), all its pictures (2), and the latest five reviews (3).

```ts
await db.orm.public.Product                          // 1
  .whereUnique({ id })                               // 1
  .include('pictures')                               // 2
  .include('reviews', (reviews) =>                   // 3
    reviews.orderBy((r) => r.id.desc()).limit(5))    // 3
  .first();
```

- **Prisma 7:** it sends a query for each table. Prisma 8 loads all of them in one query.
- **Your code:** a relation without a limit loads every related record. Set one where you don't show all.

Your users wait for each network round trip to the database.

<!-- part: cart -->

### Check, save, and show the result

[Upsert between two reads](orm/add-to-cart.md). In the shop, this is *Add to the cart*: is the product still there (1)? Set its quantity (2), and read the cart (3).

```ts
await db.orm.public.Product                          // 1
  .whereUnique({ id: productId })                    // 1
  .first();                                          // 1
await db.orm.public.CartItem.upsert({                // 2
  create: { cartId, productId, quantity },           // 2
  update: { quantity },                              // 2
  conflictOn: ['cartId', 'productId'],               // 2
});                                                  // 2
await db.orm.public.Cart                             // 3
  .whereUnique({ id: cartId })                       // 3
  .include('items')                                  // 3
  .first();                                          // 3
```

- **Your network:** each step waits for the one before.

Your users have pressed a button, and wait for all of them.

<!-- part: checkout -->

### Several changes that belong together

[Transaction with several writes](orm/checkout.md). In the shop, this is *Check out*: create the order (1), reduce the stock (2), empty the cart (3). Shortened: the shop first reads and checks the cart.

```ts
await db.transaction(async (tx) => {
  const { Order, Product, CartItem } = tx.orm.public;
  await Order.create({                               // 1
    customerId, totalCents,                          // 1
    items: (i) => i.create(items),                   // 1
  });                                                // 1
  for (const { productId, quantity } of items) {     // 2
    await Product.where({ id: productId })           // 2
      .updateFirst((p, { fns }) => ({                // 2
        stock: fns.subtract(p.stock, quantity),      // 2
      }));                                           // 2
  }                                                  // 2
  await CartItem.where({ cartId }).deleteAll();      // 3
});
```

- **Prisma 7 and 8:** each row needs a different new value, and Prisma has no call for that. So the code has a loop, with a query for each row. One SQL statement can do the whole checkout.
- **Your code:** until it ends, a transaction keeps a connection. If the transaction waits for another service, all connections are soon taken.
- **Prisma 8:** it has no transaction timeout by default. On Prisma 7, it is 5 seconds. [Set a `timeout` ↗](https://www.prisma.io/docs/orm/fundamentals/transactions#options-and-isolation-level)

Your users wait if somebody else is changing the same rows.

<!-- part: my-orders -->

### A list on two levels

[Nested relations](orm/my-orders.md). In the shop, this is *Look at my orders*: my latest ten orders (1), the products in each (2), and how many orders there are (3).

```ts
const mine = db.orm.public.Order.where({ customerId });
await mine
  .orderBy((o) => o.id.desc())                       // 1
  .limit(10)                                         // 1
  .include('items', (items) =>                       // 2
    items.include('product'))                        // 2
  .all();
await mine.aggregate((a) => ({ total: a.count() })); // 3
```

- **Prisma 7:** it sends one query for each level. Prisma 8 loads all levels in one query.

Your users notice it most if the database is far away.

<!-- part: customers -->

### A list with the latest few of each

[Latest related records of each row](orm/customers-with-latest-orders.md). In the shop, this is *Look through customers*: 50 customers (1), with the latest three orders of each (2). `after` is the last id of the page before.

```ts
await db.orm.public.Customer
  .where((c) => c.id.gt(after))                      // 1
  .orderBy((c) => c.id.asc())                        // 1
  .limit(50)                                         // 1
  .include('orders', (orders) =>                     // 2
    orders.orderBy((o) => o.id.desc()).limit(3))     // 2
  .all();
```

- **Prisma 7:** by default, it also fetches the whole history of all 50 rows into the app.
- **Not clear yet:** with an index on the relation only, here the customer, every way got slow once the histories were long, handwritten SQL, too. **What cures it:** an index that also has the column that you sort by.

Your users notice nothing at first, and wait a third of a second once the histories are long.

<!-- chart: two bars for each tool and length of the history, one for each index. The amounts of data are those of the try -->

**Median response time by the index: on the customer, and on customer and order id**

| | 50 orders each | 1,000 orders each |
| --- | ---: | ---: |
| Prisma 8 | 8.5 → 5.7 ms | 354 → 6 ms |
| Prisma 7 | 14.8 → 12.9 ms | 121 → 107 ms |
| Prisma 7 with its preview feature `relationJoins` | 14.5 → 4.0 ms | 317 → 5 ms |
| SQL without an ORM | 6.8 → 3.7 ms | 313 → 4 ms |

<!-- sign: calls -->
<details><summary>Try, not the shop: single calls on a shared machine</summary>

Median of calls one after the other, with a 2.5 ms network round trip to the database, on a machine that others used at the same time. The orders of all customers lie mixed in the table, as they come in over time. Prisma 8.0.1 and 7.10.1, PostgreSQL 18, December 2026. The shop will measure the same, and these figures can still change.

</details>

<!-- /chart -->

<!-- part: spent -->

### A list with totals for each

[Counts and sums of related records](orm/what-customers-spent.md). In the shop, this is *See what customers spent*: 50 customers (1), the number of their orders (2), and what they spent (3).

```ts
await db.orm.public.Customer
  .where((c) => c.id.gt(after))                      // 1
  .orderBy((c) => c.id.asc())                        // 1
  .limit(50)                                         // 1
  .include('orders', (orders) => orders.combine({
    count: orders.count(),                           // 2
    spent: orders.sum('totalCents'),                 // 3
  }))
  .all();
```

- **Prisma 7:** it has no call for sums of related records, so it needs a second query, and code to join the two.
- **Any tool:** the database adds up the whole history of each row, whenever somebody looks.

Your users find the page slower, the longer the histories get.

<!-- part: import -->

### A new record with two levels below it

[Nested create](orm/import-a-customer.md). In the shop, this is *Import a customer*: a customer (1) with 20 orders (2) of one item each (3), in one call.

```ts
await db.orm.public.Customer.create({                // 1
  ...customer,                                       // 1
  orders: (o) => o.create(                           // 2
    orders.map(({ items, ...order }) => ({           // 2
      ...order,                                      // 2
      items: (i) => i.create(items),                 // 3
    })),
  ),
});
```

- **Prisma 7 and 8:** a nested create with two levels becomes a query for each record on them. With one level, it doesn't. [What to write instead](orm/workarounds.md)

Your users wait at every import, and more with every record.

<!-- chart: three bars, with the number of queries -->

**Response time**

| | Response time | Queries |
| --- | ---: | ---: |
| Prisma 8 | 114 ms | 43 |
| Prisma 7 | 112–120 ms | 44 |
| SQL without an ORM | 13–14 ms | 5 |

<!-- sign: calls -->
<details><summary>Trial, not the shop: single calls on a busy computer</summary>

Rougher than the other trials, with a 2.5 ms network round trip to the database. Prisma 8.0.1 and 7.10.1, Node.js 24, PostgreSQL 18. December 2026.

</details>

<!-- /chart -->

<!-- part: pack -->

### The next job in a queue

[Job queue with row locks](orm/next-order-to-pack.md). In the shop, this is *Take the next order to pack*: the oldest order that no colleague is packing (1), marked as theirs (2).

```ts
await db.transaction(async (tx) => {
  const order = await tx.orm.public.Order            // 1
    .where({ status: 'open' })                       // 1
    .orderBy((o) => o.id.asc())                      // 1
    .forUpdate({ skipLocked: true })                 // 1
    .first();                                        // 1
  if (order === null) return;
  await tx.orm.public.Order                          // 2
    .where({ id: order.id })                         // 2
    .updateFirst({ status: 'packing' });             // 2
});
```

- **Prisma 7:** it has no call for row locks, and needs raw SQL.
- **Your schema:** without an index on the status and the id, the database goes through all finished jobs before it finds an open one.
- **Your code:** the first worker locks the job. Without `skipLocked`, the second waits for it.

Your users get their work done later, the more finished jobs there are, if that index is missing.

<!-- part: all-orders -->

### A list with one related record each

[List with a to-one relation](orm/all-orders.md). In the shop, this is *Page through all orders*: 50 orders (1), each with its customer (2).

```ts
await db.orm.public.Order
  .orderBy((o) => o.id.desc())                       // 1
  .cursor({ id: lastSeenId })                        // 1
  .limit(50)                                         // 1
  .include('customer')                               // 2
  .all();
```

- **Your code:** with an offset, the database also reads the 999 pages before page 1,000. [Use a cursor](orm/cursor-pagination.md)

Your users find the first page fast, and with an offset, later ones slow.

<!-- part: find -->

### One record by a code or a slug

[Lookup by an indexed column](orm/order-by-tracking-number.md). In the shop, this is *Find an order by its tracking number*: one order.

```ts
await db.orm.public.Order.where({ trackingNumber }).first();
```

- **Your schema:** in a new app, Prisma 8 creates indexes for relations, but not for a column like this. Without one, the database searches the table row by row (a sequential scan). [Add indexes](orm/add-indexes.md)

Your users wait for a single record as for a long list, if the index is missing.

<!-- part: by-day -->

### Totals by day, for a chart

[Totals grouped by day](orm/sales-by-day.md). In the shop, this is *See the sales by day*: for each of the last 30 days (1), the number of orders (2) and their sum (3).

```ts
await db.query(
  db.sql.public.Order
    .select('day', (f, fns) =>                       // 1
      fns.raw`date_trunc('day', ${f.placedAt}, 'UTC')` // 1
        .returns('pg/timestamptz-date@1'))           // 1
    .select('orders', (f, fns) => fns.count(f.id))   // 2
    .select('sales', (f, fns) =>                     // 3
      fns.sum(f.totalCents))                         // 3
    .where((f, fns) => fns.gte(f.placedAt, since))   // 1
    .groupBy('day')                                  // 1
    .orderBy('day')                                  // 1
    .build(),
);
```

- **Prisma 7 and 8:** the ORM has no call that groups by day. On Prisma 8, its SQL query builder has one, with a raw expression for the day. Prisma 7 needs raw SQL.
- **Any tool:** the database reads all orders of these days, so that should be most of the work, and the tool should hardly matter.
- **Your code:** if you add up in the app instead, 43,200 orders travel there for 30 numbers. Days without orders are missing from the result.

Your users wait longer for the chart, the more happens in a day.

<!-- part: new-products -->

### Many new records at once

[Bulk create](orm/new-products.md). In the shop, this is *Add 100 products*: 100 products in one call.

```ts
await db.orm.public.Product.createAndCount(products);
```

- **PostgreSQL:** one statement takes 65,535 parameters at most, one for each value. A large file has to be split. [Create many records](orm/bulk-create.md)

Your users notice nothing, unless the file is too large.

<!-- part: price-list -->

### Many records, some new and some not

[Bulk upsert](orm/price-list.md). In the shop, this is *Load a price list*: 100 products, old and new.

```ts
await db.transaction(async (tx) => {
  for (const product of products) {
    await tx.orm.public.Product.upsert({
      create: product,
      update: { priceCents: product.priceCents },
      conflictOn: ['sku'],
    });
  }
});
```

- **Prisma 7 and 8:** they have no call for this, and send a query for each row. [Use one SQL statement](orm/workarounds.md)

Your users wait longer with every row of the file.

<!-- /walk -->

<!-- labels: no table on the page. Its rows feed the map and the request that is open: the sign, the queries as dots, the share as a number for the online shop only, and what the database does as a list. The sign and its condition are for the call shown on Prisma 8, and speak of rows and records, so that they hold in every app. The condition stands beside the sign with its version, where it names one. "Result" says whether a time was measured, in a trial, or is only expected. "Counted" isn't shown: "yes" was counted in a trial, "no" follows from the documentation, and the first run of the shop has to confirm it -->

**The work of the database, on Prisma 8**

| Request | Sign | Condition | Queries | What the database does | Planned share | Counted | Result |
| --- | --- | --- | ---: | --- | ---: | --- | --- |
| Browse a category | Data | the total | 2 | reads 20 rows by a related record, each with one related record, and counts all that match | 25% | no | expected |
| Search for a product | Data | the total, also with a trigram index | 2 | reads 20 hits, each with one related record, and counts all hits | 25% | no | expected |
| Open a product | If | with a limit | 1 | reads 1 row, all its records of one relation, and the latest 5 of another | 30% | no | expected |
| Add to the cart | If | with a database nearby | 4 | checks the login, reads 1 row, writes 1, and reads 1 with its related records | 6% | no | expected |
| Check out | Prisma | one for each row that changes | 12, with 3 such rows | checks the login, reads the draft, creates 1 row with 3 related ones, changes 3 rows, and deletes 3 | 2% | no | expected |
| Look at my orders | If | with a limit | 3 | checks the login, reads 10 rows with two levels of related records, and counts all mine | 6% | no | expected |
| Look through customers | If | with the sort column in the index. On Prisma 7, also with `relationJoins` | 2 | checks the login, reads 50 rows, and returns the latest 3 related records of each | 2% | yes | trial |
| See what customers spent | Data | the sum | 2 | checks the login, reads 50 rows, and adds up all related records of each | 2% | no | expected |
| Import a customer | Prisma | one for each record on two levels | 43 | creates 1 row, 20 related ones, and 1 below each | now and then | yes | trial |
| Take the next order to pack | If | with an index on status and id | 5 | checks the login, locks 1 row, and changes it | 2% | no | expected |
| Page through all orders | If | with a cursor | 1 | reads 50 rows, each with one related record | now and then | no | expected |
| Find an order by its tracking number | If | with an index | 1 | reads 1 row | now and then | no | expected |
| See the sales by day | Data | the orders of these days | 1 | reads 43,200 rows, and adds them up into 30 | now and then | no | expected |
| Add 100 products | If | up to 65,535 values | 1 | creates 100 rows | now and then | yes | expected |
| Load a price list | Prisma | one for each row | 102 | creates or changes 100 rows | now and then | yes | expected |

<!-- /labels -->

The start and the end of a transaction count as queries, and so does the check of the login, which all requests from the cart on need. We chose the shares of the requests after a bookstore's, published in 1999. The shares of the staff's requests are a guess.

## The shop's data, as planned: 500,000 orders of 10,000 customers

This is a shop that has run for years. For each request, we will also measure it when it was young, with 50,000 orders of 5,000 customers. If your tables have millions of rows, what gets slower as your data grows will take longer than in the shop. And your app does more for each request. [What our figures mean for your app](orm/your-own-app.md)

<!-- picture: the tables as boxes, with lines for the relations. The number of records stands in the box -->

**Records in each table**

| | How many | Belongs to |
| --- | ---: | --- |
| Customer | 10,000 | |
| Order | 500,000: 50 for each customer on average, from none to 175. For the extreme, 50 more customers have 1,000 each | a customer |
| Order item | 1 to 5 for each order | an order, a product |
| Product | 5,000 | several of 20 categories |
| Review | 50 for each product on average | a product |
| Picture | several for each product | a product |
| Cart, with its items | 1 to 5 products in each | a customer |

<!-- /picture -->

---

**Read next:** [Best practices](orm/best-practices.md)

By the team that develops [Prisma ORM ↗](https://www.prisma.io/docs/orm). Prisma 8 is the current version. SQL without an ORM, sent through the `pg` driver, shows how fast the same work can be.

<!-- Sources: spec.md, section 1 (requests, shares, 10,000 customers, 500,000 orders, login check) and section 2 (causes), architecture.md, "Why these tasks" (trigram index, 5,000 products), "What we checked about Prisma 7 and 8" (statements counted) and "Who causes a slow pattern", trials/application-queries (the bookstore, and that apps of all kinds have these queries), shop/seed.sql, shop/schema.sql and shop/prisma8/calls.ts on the branch performance-site. Check out: BEGIN, cart, SAVEPOINT, order, items, RELEASE, 3 products, deletion, COMMIT, because a nested write in a transaction runs in a savepoint of its own (documentation, transactions-and-runtime). The code shown leaves out the reading of the cart, so it sends 10. Response times: architecture.md, "The indexes" (a try), and trials/prisma-8-first-results, "Other calls". Sales by day: spec.md, section 2. Its code follows the documentation of the query builder, and nobody has run it. That Prisma has no call that gives many rows different values: trials/application-queries. Views stand with each article, hours with each timesheet, and prices with each night, so that the query of the other apps is the same. That one record with relations takes one statement on Prisma 8 and one for each table on Prisma 7 follows from an order with its customer and items (1 and 3). The other three apps are examples in which the query has the same shape. They aren't built and aren't measured. -->
