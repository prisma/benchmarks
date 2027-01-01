-- The tables of the shop, which every tool uses. prisma7/schema.prisma and prisma8/contract.prisma describe the
-- same ones, and `pnpm shop:check` compares the three.
create table "Customer" (
  id serial primary key,
  email text not null unique,
  name text not null,
  phone text,
  city text not null,
  country text not null,
  "createdAt" timestamptz(3) not null default now()
);

create table "Product" (
  id serial primary key,
  sku text not null unique,
  name text not null,
  description text not null,
  "priceCents" integer not null,
  stock integer not null constraint product_stock check (stock >= 0),
  "weightGrams" integer,
  attributes jsonb not null,
  -- Stored with the product, and worked out again when a review is added.
  rating float8,
  "reviewCount" integer not null default 0,
  "createdAt" timestamptz(3) not null default now()
);

create table "Category" (
  id serial primary key,
  slug text not null unique,
  name text not null,
  "parentId" integer references "Category"
);
create index on "Category" ("parentId");

create table "ProductCategory" (
  "productId" integer not null references "Product",
  "categoryId" integer not null references "Category",
  primary key ("productId", "categoryId")
);
create index on "ProductCategory" ("productId");
create index on "ProductCategory" ("categoryId");

create table "Picture" (
  id serial primary key,
  "productId" integer not null references "Product",
  -- The main picture has the position 1.
  position integer not null,
  url text not null,
  alt text not null
);
create index on "Picture" ("productId");

create table "Review" (
  id serial primary key,
  "productId" integer not null references "Product",
  "customerId" integer not null references "Customer",
  author text not null,
  stars integer not null,
  title text not null,
  body text not null,
  "createdAt" timestamptz(3) not null default now()
);
create index on "Review" ("productId");
create index on "Review" ("customerId");

create table "Cart" (
  id serial primary key,
  "customerId" integer not null references "Customer",
  "createdAt" timestamptz(3) not null default now()
);
create index on "Cart" ("customerId");

create table "Session" (
  id serial primary key,
  token text not null unique,
  "customerId" integer not null references "Customer",
  -- The cart that the shop fills when this customer adds a product.
  "cartId" integer not null references "Cart",
  "expiresAt" timestamptz(3) not null
);
create index on "Session" ("customerId");
create index on "Session" ("cartId");

create table "CartItem" (
  "cartId" integer not null references "Cart",
  "productId" integer not null references "Product",
  quantity integer not null,
  primary key ("cartId", "productId")
);
create index on "CartItem" ("cartId");
create index on "CartItem" ("productId");

create table "Order" (
  id serial primary key,
  "customerId" integer not null references "Customer",
  -- open, packing, shipped or delivered, and in a checkout with a payment first unpaid, or in the end cancelled
  status text not null default 'open',
  "totalCents" integer not null,
  "trackingNumber" text,
  "placedAt" timestamptz(3) not null default now()
);
create index on "Order" ("customerId");
create index on "Order" ("trackingNumber");
create index on "Order" ("placedAt");
create index order_open on "Order" (id) where status = 'open';

create table "OrderItem" (
  id serial primary key,
  "orderId" integer not null references "Order",
  "productId" integer not null references "Product",
  quantity integer not null,
  "priceCents" integer not null
);
create index on "OrderItem" ("orderId");
create index on "OrderItem" ("productId");

-- The benchmark doesn't use the tables below. They are here because an app has many more tables than one
-- request needs, and an ORM loads the description of all of them.
create table "Tag" (
  id serial primary key,
  name text not null unique
);

create table "ProductTag" (
  "productId" integer not null references "Product",
  "tagId" integer not null references "Tag",
  primary key ("productId", "tagId")
);
create index on "ProductTag" ("productId");
create index on "ProductTag" ("tagId");

create table "Collection" (
  id serial primary key,
  slug text not null unique,
  name text not null,
  "startsAt" timestamptz(3),
  "endsAt" timestamptz(3)
);

create table "CollectionProduct" (
  "collectionId" integer not null references "Collection",
  "productId" integer not null references "Product",
  primary key ("collectionId", "productId")
);
create index on "CollectionProduct" ("collectionId");
create index on "CollectionProduct" ("productId");

create table "ProductDocument" (
  id serial primary key,
  "productId" integer not null references "Product",
  title text not null,
  url text not null
);
create index on "ProductDocument" ("productId");

create table "Question" (
  id serial primary key,
  "productId" integer not null references "Product",
  "customerId" integer not null references "Customer",
  body text not null,
  "createdAt" timestamptz(3) not null default now()
);
create index on "Question" ("productId");
create index on "Question" ("customerId");

create table "ReviewVote" (
  "reviewId" integer not null references "Review",
  "customerId" integer not null references "Customer",
  helpful boolean not null,
  primary key ("reviewId", "customerId")
);
create index on "ReviewVote" ("reviewId");
create index on "ReviewVote" ("customerId");

create table "PriceChange" (
  id serial primary key,
  "productId" integer not null references "Product",
  "oldCents" integer not null,
  "newCents" integer not null,
  "changedAt" timestamptz(3) not null default now()
);
create index on "PriceChange" ("productId");

create table "Address" (
  id serial primary key,
  "customerId" integer not null references "Customer",
  name text not null,
  street text not null,
  "postalCode" text not null,
  city text not null,
  country text not null,
  "isDefault" boolean not null default false
);
create index on "Address" ("customerId");

create table "CustomerGroup" (
  id serial primary key,
  name text not null unique
);

create table "CustomerGroupMember" (
  "customerId" integer not null references "Customer",
  "groupId" integer not null references "CustomerGroup",
  primary key ("customerId", "groupId")
);
create index on "CustomerGroupMember" ("customerId");
create index on "CustomerGroupMember" ("groupId");

create table "Wishlist" (
  id serial primary key,
  "customerId" integer not null references "Customer",
  name text not null,
  "createdAt" timestamptz(3) not null default now()
);
create index on "Wishlist" ("customerId");

create table "WishlistItem" (
  "wishlistId" integer not null references "Wishlist",
  "productId" integer not null references "Product",
  "addedAt" timestamptz(3) not null default now(),
  primary key ("wishlistId", "productId")
);
create index on "WishlistItem" ("wishlistId");
create index on "WishlistItem" ("productId");

create table "PointsEntry" (
  id serial primary key,
  "customerId" integer not null references "Customer",
  points integer not null,
  reason text not null,
  "createdAt" timestamptz(3) not null default now()
);
create index on "PointsEntry" ("customerId");

create table "Subscriber" (
  id serial primary key,
  email text not null unique,
  "confirmedAt" timestamptz(3),
  "createdAt" timestamptz(3) not null default now()
);

create table "Newsletter" (
  id serial primary key,
  subject text not null,
  body text not null,
  "sentAt" timestamptz(3)
);

create table "NewsletterDelivery" (
  "newsletterId" integer not null references "Newsletter",
  "subscriberId" integer not null references "Subscriber",
  "openedAt" timestamptz(3),
  primary key ("newsletterId", "subscriberId")
);
create index on "NewsletterDelivery" ("newsletterId");
create index on "NewsletterDelivery" ("subscriberId");

create table "Supplier" (
  id serial primary key,
  name text not null,
  email text not null,
  country text not null
);

create table "SupplierOffer" (
  "supplierId" integer not null references "Supplier",
  "productId" integer not null references "Product",
  "costCents" integer not null,
  "deliveryDays" integer not null,
  primary key ("supplierId", "productId")
);
create index on "SupplierOffer" ("supplierId");
create index on "SupplierOffer" ("productId");

create table "Warehouse" (
  id serial primary key,
  code text not null unique,
  name text not null,
  country text not null
);

create table "Purchase" (
  id serial primary key,
  "supplierId" integer not null references "Supplier",
  "warehouseId" integer not null references "Warehouse",
  status text not null default 'ordered',
  "orderedAt" timestamptz(3) not null default now()
);
create index on "Purchase" ("supplierId");
create index on "Purchase" ("warehouseId");

create table "PurchaseItem" (
  id serial primary key,
  "purchaseId" integer not null references "Purchase",
  "productId" integer not null references "Product",
  quantity integer not null,
  "costCents" integer not null
);
create index on "PurchaseItem" ("purchaseId");
create index on "PurchaseItem" ("productId");

create table "StockLevel" (
  "warehouseId" integer not null references "Warehouse",
  "productId" integer not null references "Product",
  quantity integer not null,
  shelf text,
  primary key ("warehouseId", "productId")
);
create index on "StockLevel" ("warehouseId");
create index on "StockLevel" ("productId");

create table "StockMovement" (
  id serial primary key,
  "warehouseId" integer not null references "Warehouse",
  "productId" integer not null references "Product",
  change integer not null,
  reason text not null,
  "createdAt" timestamptz(3) not null default now()
);
create index on "StockMovement" ("warehouseId");
create index on "StockMovement" ("productId");

create table "OrderEvent" (
  id serial primary key,
  "orderId" integer not null references "Order",
  kind text not null,
  details jsonb not null,
  "createdAt" timestamptz(3) not null default now()
);
create index on "OrderEvent" ("orderId");

create table "Payment" (
  id serial primary key,
  "orderId" integer not null references "Order",
  method text not null,
  status text not null default 'pending',
  "amountCents" integer not null,
  "createdAt" timestamptz(3) not null default now()
);
create index on "Payment" ("orderId");

create table "Refund" (
  id serial primary key,
  "paymentId" integer not null references "Payment",
  "amountCents" integer not null,
  reason text not null,
  "createdAt" timestamptz(3) not null default now()
);
create index on "Refund" ("paymentId");

create table "Invoice" (
  id serial primary key,
  number text not null unique,
  "orderId" integer not null references "Order",
  "issuedAt" timestamptz(3) not null default now()
);
create index on "Invoice" ("orderId");

create table "Carrier" (
  id serial primary key,
  name text not null unique,
  "trackingUrl" text not null
);

create table "Shipment" (
  id serial primary key,
  "orderId" integer not null references "Order",
  "warehouseId" integer not null references "Warehouse",
  "carrierId" integer not null references "Carrier",
  "addressId" integer not null references "Address",
  "shippedAt" timestamptz(3)
);
create index on "Shipment" ("orderId");
create index on "Shipment" ("warehouseId");
create index on "Shipment" ("carrierId");
create index on "Shipment" ("addressId");

create table "ShipmentItem" (
  "shipmentId" integer not null references "Shipment",
  "orderItemId" integer not null references "OrderItem",
  quantity integer not null,
  primary key ("shipmentId", "orderItemId")
);
create index on "ShipmentItem" ("shipmentId");
create index on "ShipmentItem" ("orderItemId");

create table "Return" (
  id serial primary key,
  "orderId" integer not null references "Order",
  status text not null default 'announced',
  "createdAt" timestamptz(3) not null default now()
);
create index on "Return" ("orderId");

create table "ReturnItem" (
  "returnId" integer not null references "Return",
  "orderItemId" integer not null references "OrderItem",
  quantity integer not null,
  reason text not null,
  primary key ("returnId", "orderItemId")
);
create index on "ReturnItem" ("returnId");
create index on "ReturnItem" ("orderItemId");

create table "ShippingZone" (
  id serial primary key,
  name text not null unique,
  countries jsonb not null
);

create table "ShippingRate" (
  id serial primary key,
  "zoneId" integer not null references "ShippingZone",
  "carrierId" integer not null references "Carrier",
  "upToGrams" integer not null,
  "priceCents" integer not null
);
create index on "ShippingRate" ("zoneId");
create index on "ShippingRate" ("carrierId");

create table "TaxRate" (
  id serial primary key,
  country text not null,
  name text not null,
  percent float8 not null,
  unique (country, name)
);

create table "Discount" (
  id serial primary key,
  name text not null,
  percent integer not null,
  "productId" integer references "Product",
  "groupId" integer references "CustomerGroup",
  "startsAt" timestamptz(3),
  "endsAt" timestamptz(3)
);
create index on "Discount" ("productId");
create index on "Discount" ("groupId");

create table "Coupon" (
  id serial primary key,
  code text not null unique,
  "amountCents" integer not null,
  "expiresAt" timestamptz(3)
);

create table "CouponRedemption" (
  id serial primary key,
  "couponId" integer not null references "Coupon",
  "orderId" integer not null references "Order",
  "customerId" integer not null references "Customer",
  "redeemedAt" timestamptz(3) not null default now()
);
create index on "CouponRedemption" ("couponId");
create index on "CouponRedemption" ("orderId");
create index on "CouponRedemption" ("customerId");

create table "Employee" (
  id serial primary key,
  email text not null unique,
  name text not null,
  active boolean not null default true
);

create table "Answer" (
  id serial primary key,
  "questionId" integer not null references "Question",
  "employeeId" integer not null references "Employee",
  body text not null,
  "createdAt" timestamptz(3) not null default now()
);
create index on "Answer" ("questionId");
create index on "Answer" ("employeeId");

create table "CustomerNote" (
  id serial primary key,
  "customerId" integer not null references "Customer",
  "employeeId" integer not null references "Employee",
  body text not null,
  "createdAt" timestamptz(3) not null default now()
);
create index on "CustomerNote" ("customerId");
create index on "CustomerNote" ("employeeId");

create table "Role" (
  id serial primary key,
  name text not null unique,
  permissions jsonb not null
);

create table "EmployeeRole" (
  "employeeId" integer not null references "Employee",
  "roleId" integer not null references "Role",
  primary key ("employeeId", "roleId")
);
create index on "EmployeeRole" ("employeeId");
create index on "EmployeeRole" ("roleId");

create table "AuditEntry" (
  id serial primary key,
  "employeeId" integer not null references "Employee",
  action text not null,
  details jsonb not null,
  "createdAt" timestamptz(3) not null default now()
);
create index on "AuditEntry" ("employeeId");

create table "Page" (
  id serial primary key,
  slug text not null unique,
  title text not null,
  body text not null,
  published boolean not null default false,
  "updatedAt" timestamptz(3) not null default now()
);

create table "Setting" (
  key text primary key,
  value jsonb not null
);
