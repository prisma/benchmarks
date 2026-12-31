# The pages of the site

Every page as Markdown, with all that a visitor sees. The wireframe and the site are made from these files, so a text is changed here and nowhere else. What the pages answer to: [site.md](../site.md), [questions.md](../questions.md), [people.md](../people.md). Titles: [page-titles.md](../page-titles.md).

## The form of a page

**What GitHub shows below the head is on the page. The head and the HTML comments aren't.** They are for whoever builds or reviews the page.

**The head,** between two lines of `---`, says what the page is:

| Field | What it says |
| --- | --- |
| `address` | Where the page is on the site. The file has the same path, and the front page is `index.md` |
| `section` | Benchmarks, Best practices, Upgrading, Progress, How we measure, or none |
| `search-title` | The title in search results and shared links. The heading of the page is shorter |
| `for`, `question` | Who comes, and with which of the [questions](../questions.md) |
| `promise` | What the visitor gets, which the first picture has to prove |
| `missing` | What keeps the page from keeping its promise today |

**Comments mark the parts that aren't plain text.** What belongs to a part stands between its comment and the next `/` comment:

| Comment | What stands in it |
| --- | --- |
| `<!-- chart: ... -->` … `<!-- /chart -->` | The bold line is the title of the chart. The table holds its data. The text after it is the caption. The comment says which form the chart has, and what it has to make visible |
| `<!-- switch: ... -->` … `<!-- /switch -->` | Views of which one is shown at a time. Each begins with a line of bold text, the name of its button |
| `<!-- actions -->` … `<!-- /actions -->` | Buttons. The first is the main one |
| `<!-- sign: calls -->`, `load`, `nightly`, `shop` or `others` (tests by others, or not only by us) | Under a chart: what its figures were measured on. The summary is always in sight, and the rest opens with a click. The word after `sign` chooses the small picture |
| `<!-- in-the-shop: ... -->` | A link with a small picture of a screen. It leads to the place of a query on the page of the example app |
| `<!-- picture: ... -->` … `<!-- /picture -->` | A drawing. The table says what stands in it |
| `<!-- map: ... -->` … `<!-- /map -->` | The map of the example app. Each of the last five columns is an app, and one shows at a time. A row *Not in the shop* belongs to the screen above it, and doesn't open |
| `<!-- labels: ... -->` … `<!-- /labels -->` | A table that feeds the map and the open request, and that the page doesn't show as a table |
| `<!-- walk: ... -->` … `<!-- /walk -->` | The requests of the example app, one at a time. Each has the plain name as its heading, a line with the term and the shop's request in italics, the code, a list whose first words in bold name the cause, and a line that begins with "Your users". In the code, `// 1` names the part of the screen that a line loads. Together with the table of labels, it is what GitHub shows and the page doesn't |
| `<!-- part: name -->` | The heading below has the address `#name`. It stays when the heading changes with the results |

A plain table is a table on the page. Links between pages lead to the files, and those marked ↗ leave the site. Sentences and headings with a figure follow the chart of their section, and change with it.

## The tree

**This is the one list of names for the queries, on the whole site.** Each has three: the term that people search for, which is the title of its page. The plain name, which comes first wherever the query is named elsewhere, with the term beside it. And in italics, what one does in the shop.

Pages without a link aren't written yet. They keep the addresses given here. The front page and the example app belong to the whole site, and the rest to Prisma ORM.

- **[Front page](index.md)** `/`
- **[The example app](example-app.md)** `/example-app`
- **Benchmarks** `/orm/benchmarks`
  - The whole app under load `/orm/under-load`
  - Memory use `/orm/memory`
  - Server startup `/orm/server-startup`
  - What Prisma adds to a single call `/orm/overhead`
  - Reading
    - One record with relations · One record and what belongs to it · *Open a product* `/orm/product-page`
    - Pagination with total count · A page of a list, with the total · *Browse a category* `/orm/products-of-a-category`
    - Text search with a filter · A search by a word, with a filter · *Search for a product* `/orm/product-search`
    - Nested relations · A list on two levels · *Look at my orders* `/orm/my-orders`
    - [Latest related records of each row](orm/customers-with-latest-orders.md) · A list with the latest few of each · *Look through customers* `/orm/customers-with-latest-orders`
    - Counts and sums of related records · A list with totals for each · *See what customers spent* `/orm/what-customers-spent`
    - List with a to-one relation · A list with one related record each · *Page through all orders* `/orm/all-orders`
    - Lookup by an indexed column · One record by a code or a slug · *Find an order by its tracking number* `/orm/order-by-tracking-number`
    - Totals grouped by day · Totals by day, for a chart · *See the sales by day* `/orm/sales-by-day`
  - Writing
    - Upsert between two reads · Check, save, and show the result · *Add to the cart* `/orm/add-to-cart`
    - Transaction with several writes · Several changes that belong together · *Check out* `/orm/checkout`
    - Job queue with row locks · The next job in a queue · *Take the next order to pack* `/orm/next-order-to-pack`
    - Bulk create · Many new records at once · *Add 100 products* `/orm/new-products`
  - Slow because of Prisma
    - Every query on a busy server: The whole app under load, see above
    - Nested create · A new record with two levels below it · *Import a customer* `/orm/import-a-customer`
    - Concurrent lookups by id · Many lookups at the same time · *Look up the customer of each order* `/orm/customers-of-orders`
    - Bulk upsert · Many records, some new and some not · *Load a price list* `/orm/price-list`
- **Best practices** `/orm/best-practices`
  - Find the cause by symptom `/orm/find-the-cause`
  - [Avoid N+1 queries](orm/avoid-n-plus-1-queries.md) `/orm/avoid-n-plus-1-queries`
  - Limit the rows of every list `/orm/limit-results`
  - Add indexes `/orm/add-indexes`
  - Cursor instead of offset pagination `/orm/cursor-pagination`
  - Bulk create instead of a loop `/orm/bulk-create`
  - Avoid long-running transactions `/orm/avoid-long-transactions`
  - Workarounds where Prisma is slow `/orm/workarounds`
- **[Upgrading from Prisma 7](orm/upgrading-from-prisma-7.md)** `/orm/upgrading-from-prisma-7`
- **Progress** `/orm/progress`
- **How we measure** `/orm/how-we-measure`
  - Test conditions `/orm/test-conditions`
  - What the results mean for your app `/orm/your-own-app`
  - [Why benchmarks disagree](orm/why-benchmarks-disagree.md) `/orm/why-benchmarks-disagree`
  - Run it yourself `/orm/run-it-yourself`
  - What isn't measured `/orm/not-measured`
- **All results** `/orm/all-results`
