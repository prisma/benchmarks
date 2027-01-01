-- Fills the tables that the benchmark uses. The settings say how much there is, and the same ones always give
-- the same rows:
--   shop.customers           a multiple of 100
--   shop.orders_each         orders for each customer on average, a multiple of 10
--   shop.products            a multiple of 20
--   shop.reviews_each        reviews for each product on average, a multiple of 10
--   shop.carts               carts to check out
--   shop.open_carts          carts that customers are filling, each with a session: one or more for each customer
--   shop.open_orders         orders that wait to be packed: the latest ones
--   shop.long_histories      customers with 1,000 orders each
--   shop.large_category      products that are all in one more category. They are the oldest, with the lowest ids
-- The requests of the traffic ask for no customer with a long history, and for nothing of the large category.
create temp table size as
select customers, customers * orders_each as orders, products, reviews_each, carts, open_carts, open_orders, long_histories,
  large_category,
  -- Orders come every three minutes, from `opened` until `closed`.
  timestamptz '2026-12-31Z' as closed, timestamptz '2026-12-31Z' - customers * orders_each * interval '3 minutes' as opened
from (
  select current_setting('shop.customers')::int as customers, current_setting('shop.orders_each')::int as orders_each,
    current_setting('shop.products')::int as products, current_setting('shop.reviews_each')::int as reviews_each,
    current_setting('shop.carts')::int as carts, current_setting('shop.open_carts')::int as open_carts,
    current_setting('shop.open_orders')::int as open_orders,
    current_setting('shop.long_histories')::int as long_histories,
    current_setting('shop.large_category')::int as large_category
) setting;

insert into "Customer" (id, email, name, phone, city, country, "createdAt")
select id, 'customer' || id || '@example.com', 'Customer ' || id,
  case when id % 7 > 0 then '+64 21 ' || id end, 'City ' || id % 500, 'Country ' || id % 90,
  opened - id * interval '1 minute 1 millisecond'
from size, generate_series(1, customers + long_histories) id;

insert into "Product" (id, sku, name, description, "priceCents", stock, "weightGrams", attributes, "createdAt")
select id, 'SKU-' || lpad(id::text, 8, '0'), 'Product ' || id,
  repeat('What a customer reads about product ' || id || '. ', 12), 100 + id * 37 % 20000, 1000000,
  case when id % 5 > 0 then 50 + id * 13 % 5000 end,
  jsonb_build_object('colour', (array['red', 'green', 'blue'])[1 + id % 3], 'sizes', jsonb_build_array(id % 40, id % 40 + 2)),
  opened - id * interval '1 hour 1 millisecond'
from size, generate_series(1, products + large_category) id;

insert into "Category" (id, slug, name)
select id, 'category-' || id, 'Category ' || id
from size, generate_series(1, 20 + sign(large_category)::int) id;
-- A product is in one to three of the 20 categories, two on average, and a category has a tenth of the products.
insert into "ProductCategory" ("productId", "categoryId")
select large_category + id, 1 + (id + n * (id / 20 % 6 + 1)) % 20
from size, generate_series(1, products) id, generate_series(0, id / 20 % 3) n
union all
select id, 21 from size, generate_series(1, large_category) id;

-- One to five pictures, and those of a product don't come in the order of their positions.
insert into "Picture" ("productId", position, url, alt)
select id, position, 'https://images.example.com/' || id || '/' || position || '.jpg', 'Product ' || id || ', picture ' || position
from size, generate_series(1, products + large_category) id, generate_series(1, 1 + id % 5) position
order by id, position % 3, position;

-- Some products have more reviews than others. Those of different products are interleaved, as over time.
insert into "Review" ("productId", "customerId", author, stars, title, body, "createdAt")
select product, customer, 'Customer ' || customer, 1 + (product + n * 7) % 5, 'Review ' || n || ' of product ' || product,
  repeat('What a customer thinks of product ' || product || '. ', 5),
  opened + row_number() over (order by mixed) * (closed - opened) / (products * reviews_each)
from (
  select *, 1 + (product * 31 + n * 7) % customers as customer, md5(product || ' ' || n) collate "C" as mixed
  from size, generate_series(large_category + 1, large_category + products) product,
    generate_series(1, reviews_each / 10 * (array[1, 2, 3, 5, 7, 9, 12, 15, 20, 26])[1 + (product - 1) % 10]) n
) review
order by mixed;
update "Product" set rating = average, "reviewCount" = count
from (select "productId", round(avg(stars), 2)::float8 as average, count(*) from "Review" group by "productId") review
where id = "productId";

-- The product on a line of a cart or an order. The lines of one cart, or of one order, all have different products.
create function pg_temp.product_of(cart_or_order integer, line integer, size size) returns integer
immutable language sql return size.large_category + 1 + (cart_or_order * 31 + line * 3) % size.products;

insert into "Cart" (id, "customerId", "createdAt")
select id, 1 + (id - 1) % customers, closed + id * interval '1 second'
from size, generate_series(1, carts + open_carts) id;
-- Carts have 1 to 5 items in turn.
insert into "CartItem" ("cartId", "productId", quantity)
select cart, pg_temp.product_of(cart, line, size), 1 + (cart + line) % 3
from size, generate_series(1, carts + open_carts) cart, generate_series(1, 1 + (cart - 1) % 5) line;

insert into "Session" (id, token, "customerId", "cartId", "expiresAt")
select id - carts, 'session-' || lpad((id - carts)::text, 24, '0'), 1 + (id - carts - 1) % customers, id, timestamptz '2100-01-01Z'
from size, "Cart" where id > carts;
insert into "Session" (id, token, "customerId", "cartId", "expiresAt")
select open_carts + 1, 'expired', 1, 1, timestamptz '2025-01-01Z' from size;

-- Some customers order more than others: of each ten in a row, the first has no orders and the last 35%.
-- The orders of all of them come in a mixed sequence, as over time.
create temp table placed as
with ordinary as (
  select customer, row_number() over (order by md5(customer || ' ' || n) collate "C") as number
  from size, generate_series(1, customers) customer,
    generate_series(1, orders / customers / 10 * (array[0, 1, 2, 3, 5, 8, 11, 15, 20, 35])[1 + (customer - 1) % 10]) n
), long_history as (
  -- All older than 30 days, so that what the shop sold in the last 30 days doesn't depend on long histories.
  select customers + customer as customer,
    opened + (n * long_histories + customer) * (closed - interval '30 days 1 minute' - opened) / ((1000 + 1) * long_histories) as at
  from size, generate_series(1, long_histories) customer, generate_series(1, 1000) n
)
select row_number() over (order by at, customer)::int as id, customer, at from (
  select customer, closed - (orders - number) * interval '3 minutes' + interval '1 millisecond' as at from size, ordinary
  union all
  select customer, at from long_history
) all_orders;
create temp table line as
select o.id as "orderId", p.id as "productId", 1 + (o.id + n) % 3 as quantity, p."priceCents"
from size, placed o, generate_series(1, 1 + o.id % 5) n, "Product" p
where p.id = pg_temp.product_of(o.id, n, size);

insert into "Order" (id, "customerId", status, "totalCents", "trackingNumber", "placedAt")
select o.id, o.customer, case when is_open then 'open' else 'delivered' end, total,
  case when not is_open then 'TRACK-' || lpad(o.id::text, 10, '0') end, o.at
from (select placed.*, id > max(id) over () - open_orders as is_open from size, placed) o
join (select "orderId", sum(quantity * "priceCents") as total from line group by "orderId") l on l."orderId" = o.id
order by o.id;
insert into "OrderItem" ("orderId", "productId", quantity, "priceCents")
select * from line order by "orderId", "productId";

-- New rows continue after these ids.
select setval(pg_get_serial_sequence('"Customer"', 'id'), (select max(id) from "Customer")),
  setval(pg_get_serial_sequence('"Session"', 'id'), (select max(id) from "Session")),
  setval(pg_get_serial_sequence('"Product"', 'id'), (select max(id) from "Product")),
  setval(pg_get_serial_sequence('"Category"', 'id'), (select max(id) from "Category")),
  setval(pg_get_serial_sequence('"Cart"', 'id'), (select max(id) from "Cart")),
  setval(pg_get_serial_sequence('"Order"', 'id'), (select max(id) from "Order"));
