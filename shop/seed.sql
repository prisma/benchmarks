-- Fills the tables with as many customers as the setting shop.customers says, a multiple of 100, and as
-- many carts as shop.carts says. Each customer has a session, and there are ten times as many orders
-- and a tenth as many products. The same numbers always give the same rows.
create temp table size as
select customers, customers / 10 as products, current_setting('shop.carts')::int as carts
from (select current_setting('shop.customers')::int as customers) setting;

insert into "Customer" (id, email, name, phone, city, country, "createdAt")
select id, 'customer' || id || '@example.com', 'Customer ' || id,
  case when id % 7 > 0 then '+64 21 ' || id end, 'City ' || id % 500, 'Country ' || id % 90,
  timestamptz '2025-01-01Z' + id * interval '1 minute 1 millisecond'
from size, generate_series(1, customers) id;

insert into "Session" (id, token, "customerId", "expiresAt")
select id, 'session-' || lpad(id::text, 24, '0'), id, timestamptz '2100-01-01Z'
from size, generate_series(1, customers) id;
insert into "Session" (id, token, "customerId", "expiresAt")
select customers + 1, 'expired', 1, timestamptz '2025-01-01Z' from size;

insert into "Product" (id, sku, name, description, "priceCents", stock, "weightGrams", attributes, published, "createdAt")
select id, 'SKU-' || lpad(id::text, 8, '0'), 'Product ' || id,
  repeat('What a customer reads about product ' || id || '. ', 12), 100 + id * 37 % 20000, 1000000,
  case when id % 5 > 0 then 50 + id * 13 % 5000 end,
  jsonb_build_object('colour', (array['red', 'green', 'blue'])[1 + id % 3], 'sizes', jsonb_build_array(id % 40, id % 40 + 2)),
  id % 50 > 0, timestamptz '2025-01-01Z' + id * interval '1 hour 1 millisecond'
from size, generate_series(1, products) id;

-- The product on a line of a cart or an order. The lines of one cart, or of one order, all have
-- different products.
create function pg_temp.product_of(cart_or_order integer, line integer) returns integer stable language sql
return 1 + (cart_or_order * 31 + line * 3) % (select products from size);

insert into "Cart" (id, "customerId", "createdAt")
select id, 1 + (id - 1) % customers, timestamptz '2025-12-31Z' + id * interval '1 second'
from size, generate_series(1, carts) id;
-- Carts have 1 to 5 items in turn.
insert into "CartItem" ("cartId", "productId", quantity)
select cart, pg_temp.product_of(cart, line), 1 + (cart + line) % 3
from size, generate_series(1, carts) cart, generate_series(1, 1 + (cart - 1) % 5) line;

-- Some customers order more than others: of each ten in a row, the first has no orders and the last 35.
-- The orders of all of them come in a mixed sequence, as over time.
create temp table placed as
select row_number() over (order by md5(customer || ' ' || n) collate "C")::int as id, customer
from size, generate_series(1, customers) customer,
  generate_series(1, (array[0, 1, 2, 3, 5, 8, 11, 15, 20, 35])[1 + (customer - 1) % 10]) n;
create temp table line as
select o.id as "orderId", p.id as "productId", 1 + (o.id + n) % 3 as quantity, p."priceCents"
from placed o, generate_series(1, 1 + o.id % 5) n, "Product" p
where p.id = pg_temp.product_of(o.id, n);

insert into "Order" (id, "customerId", status, "totalCents", "placedAt")
select o.id, o.customer, 'delivered', total, timestamptz '2025-01-01Z' + o.id * interval '1 minute 1 millisecond'
from placed o
join (select "orderId", sum(quantity * "priceCents") as total from line group by "orderId") l on l."orderId" = o.id
order by o.id;
insert into "OrderItem" ("orderId", "productId", quantity, "priceCents")
select * from line order by "orderId", "productId";

-- New rows continue after these ids.
select setval(pg_get_serial_sequence('"Customer"', 'id'), customers),
  setval(pg_get_serial_sequence('"Session"', 'id'), customers + 1),
  setval(pg_get_serial_sequence('"Product"', 'id'), products),
  setval(pg_get_serial_sequence('"Cart"', 'id'), carts),
  setval(pg_get_serial_sequence('"Order"', 'id'), customers * 10)
from size;
