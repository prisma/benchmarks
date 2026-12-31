-- The tables of the shop, which every tool uses. prisma7/schema.prisma and prisma8/contract.prisma describe the same ones.
create table "Customer" (
  id serial primary key,
  email text not null unique,
  name text not null,
  phone text,
  city text not null,
  country text not null,
  "createdAt" timestamptz(3) not null default now()
);

create table "Session" (
  id serial primary key,
  token text not null unique,
  "customerId" integer not null references "Customer",
  "expiresAt" timestamptz(3) not null
);
create index on "Session" ("customerId");

create table "Product" (
  id serial primary key,
  sku text not null unique,
  name text not null,
  description text not null,
  "priceCents" integer not null,
  -- The check makes a checkout fail when it would sell more than there is, whichever tool sends it.
  stock integer not null check (stock >= 0),
  "weightGrams" integer,
  attributes jsonb not null,
  published boolean not null default true,
  "createdAt" timestamptz(3) not null default now()
);

create table "Cart" (
  id serial primary key,
  "customerId" integer not null references "Customer",
  "createdAt" timestamptz(3) not null default now()
);
create index on "Cart" ("customerId");

create table "CartItem" (
  "cartId" integer not null references "Cart",
  "productId" integer not null references "Product",
  quantity integer not null,
  primary key ("cartId", "productId")
);
create index on "CartItem" ("productId");

create table "Order" (
  id serial primary key,
  "customerId" integer not null references "Customer",
  status text not null default 'open',
  "totalCents" integer not null,
  "placedAt" timestamptz(3) not null default now()
);
create index on "Order" ("customerId", id);

create table "OrderItem" (
  id serial primary key,
  "orderId" integer not null references "Order",
  "productId" integer not null references "Product",
  quantity integer not null,
  "priceCents" integer not null
);
create index on "OrderItem" ("orderId");
create index on "OrderItem" ("productId");
