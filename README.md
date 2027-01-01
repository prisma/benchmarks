# Trial nights of the shop

**These numbers are not for comparing tools, and not to be cited.** Every night, we measure an online shop, written with `pg`, Prisma 7, and the last release and the newest unreleased build of Prisma 8. We do that to find out how much the results vary. They vary a lot, because the machine shares its processor with other programs: from one run to the next, the order of two tools can turn round.

How it is measured stands in [the README](https://github.com/prisma/benchmarks/blob/performance-site/README.md#measure-it).

## The last night

Run 2027-01-01T11-06-44-471Z, on 4 cores with 12 GB of memory

Response time in ms: median, and 95th percentile if there are at least 200 answers

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, 100 per second | 3.28, 8.52 | 3.28, 8.35 | 2.71, 7.87 | 2.63, 7.94 | 2.43, 7.05 | 2.58, 7.34 | 1.93, 4.24 | 1.93, 4.33 |
| product page, 100 per second | 3.09, 4.37 | 3.12, 4.16 | 2.41, 3.44 | 2.36, 3.48 | 2.18, 2.79 | 2.29, 3.21 | 1.73, 2.11 | 1.77, 2.14 |
| category, 100 per second | 3.28, 4.64 | 3.31, 4.24 | 2.85, 4.51 | 2.77, 4.64 | 2.58, 3.66 | 2.74, 4.04 | 2.01, 2.36 | 2.01, 2.36 |
| add to cart, 100 per second | 6.84, 9.13 | 6.98, 8.69 | 6.19, 7.87 | 6.13, 8.60 | 5.84, 7.34 | 6.07, 8.18 | 4.12, 4.51 | 4.16, 4.51 |
| my orders, 100 per second | 5.89, 8.02 | 6.01, 7.41 | 4.12, 5.55 | 4.08, 5.89 | 3.77, 4.83 | 3.92, 5.28 | 3.31, 3.69 | 3.31, 3.77 |
| checkout, 100 per second | 18 | 18 | 18 | 18 | 16 | 17 | 3.24 | 3.28 |
| customers with their latest orders, 100 per second | 11 | 11 | 8.52 | 8.10 | 7.12 | 7.56 | 6.19 | 6.19 |
| customers with what they spent, 100 per second | 7.56 | 7.48 | 7.12 | 6.91 | 6.38 | 6.64 | 5.72 | 5.78 |
| next order to pack, 100 per second | 6.91 | 6.91 | 7.34 | 7.34 | 6.84 | 7.05 | 2.82 | 2.88 |
| whole traffic, 200 per second | 3.21, 8.86 | 3.12, 9.50 | 2.53, 7.71 | 2.56, 8.52 | 2.34, 6.91 | 2.38, 7.05 | 1.84, 4.29 | 1.84, 4.37 |
| product page, 200 per second | 3.03, 4.98 | 3.00, 4.74 | 2.25, 3.28 | 2.29, 3.96 | 2.09, 2.63 | 2.14, 2.71 | 1.67, 2.03 | 1.67, 2.03 |
| category, 200 per second | 3.21, 5.03 | 3.15, 4.69 | 2.69, 4.16 | 2.69, 4.83 | 2.48, 3.51 | 2.56, 3.69 | 1.93, 2.27 | 1.91, 2.27 |
| add to cart, 200 per second | 6.84, 9.22 | 6.84, 9.50 | 6.01, 8.10 | 6.07, 8.95 | 5.78, 7.19 | 5.78, 7.19 | 4.04, 4.46 | 4.04, 4.51 |
| my orders, 200 per second | 5.84, 7.94 | 5.84, 8.27 | 3.92, 5.50 | 3.96, 6.07 | 3.66, 4.83 | 3.69, 4.88 | 3.18, 3.62 | 3.18, 3.69 |
| checkout, 200 per second | 18, 23 | 18, 22 | 17, 21 | 18, 22 | 16, 20 | 17, 20 | 3.15, 3.41 | 3.15, 3.84 |
| customers with their latest orders, 200 per second | 11, 15 | 10, 14 | 8.18, 11 | 8.02, 10 | 7.05, 8.60 | 7.19, 8.95 | 6.13, 7.34 | 6.07, 7.94 |
| customers with what they spent, 200 per second | 7.56, 11 | 7.34, 9.22 | 6.84, 9.13 | 6.91, 9.31 | 6.32, 7.41 | 6.51, 7.79 | 5.66, 6.84 | 5.66, 7.05 |
| next order to pack, 200 per second | 6.77, 9.41 | 6.71, 10 | 7.05, 9.69 | 7.26, 10 | 6.71, 8.02 | 6.84, 8.52 | 2.74, 3.48 | 2.74, 3.06 |
| whole traffic, 400 per second | 3.15, 9.69 | 3.15, 10 | 2.53, 8.10 | 2.66, 13 | 2.36, 7.12 | 2.38, 7.26 | 1.77, 4.08 | 1.80, 4.20 |
| product page, 400 per second | 2.94, 5.34 | 3.00, 5.95 | 2.22, 3.51 | 2.27, 5.78 | 2.05, 2.88 | 2.09, 2.88 | 1.58, 1.84 | 1.63, 1.93 |
| category, 400 per second | 3.12, 5.50 | 3.15, 6.07 | 2.69, 4.69 | 2.77, 6.51 | 2.50, 3.84 | 2.53, 3.96 | 1.84, 2.09 | 1.88, 2.16 |
| add to cart, 400 per second | 6.77, 9.99 | 6.84, 11 | 6.19, 8.95 | 6.45, 12 | 5.84, 7.94 | 5.89, 7.79 | 3.92, 4.33 | 4.00, 4.55 |
| my orders, 400 per second | 5.78, 8.78 | 5.84, 9.69 | 3.96, 6.13 | 4.08, 8.78 | 3.69, 5.13 | 3.69, 5.28 | 3.09, 3.48 | 3.15, 3.55 |
| checkout, 400 per second | 18, 24 | 18, 23 | 18, 24 | 19, 27 | 17, 21 | 17, 21 | 3.03, 3.44 | 3.12, 3.51 |
| customers with their latest orders, 400 per second | 11, 15 | 11, 16 | 8.27, 12 | 8.27, 13 | 7.19, 9.13 | 7.26, 9.41 | 5.84, 6.77 | 6.01, 7.12 |
| customers with what they spent, 400 per second | 7.48, 11 | 7.34, 11 | 6.98, 9.60 | 7.05, 11 | 6.38, 8.35 | 6.51, 8.60 | 5.44, 6.32 | 5.61, 6.45 |
| next order to pack, 400 per second | 6.64, 9.99 | 6.77, 11 | 7.34, 9.99 | 7.63, 13 | 6.84, 8.60 | 6.91, 8.78 | 2.66, 2.91 | 2.71, 2.97 |
| whole traffic, 80% of its maximum | 4.98, 19 | 7.48, 44 | 3.88, 17 | the tool failed | 4.04, 24 | 3.12, 16 | 2.91, 10 | 2.50, 8.60 |
| product page, 80% of its maximum | 3.92, 14 | 6.07, 39 | 2.97, 10 | the tool failed | 3.06, 16 | 2.43, 6.71 | 2.27, 7.26 | 1.99, 5.89 |
| category, 80% of its maximum | 4.16, 14 | 6.38, 38 | 3.80, 11 | the tool failed | 4.00, 17 | 3.24, 7.94 | 2.56, 7.71 | 2.29, 6.26 |
| add to cart, 80% of its maximum | 8.78, 30 | 13, 79 | 8.52, 25 | the tool failed | 9.22, 58 | 7.41, 16 | 6.01, 19 | 5.23, 14 |
| my orders, 80% of its maximum | 7.34, 25 | 11, 69 | 5.34, 17 | the tool failed | 5.55, 26 | 4.51, 11 | 4.42, 14 | 4.00, 11 |
| checkout, 80% of its maximum | 21, 36 | 26, 62 | 24, 44 | the tool failed | 24, 58 | 21, 34 | 4.37, 14 | 4.00, 11 |
| customers with their latest orders, 80% of its maximum | 13, 27 | 15, 59 | 10, 25 | the tool failed | 10, 37 | 8.78, 15 | 9.04, 20 | 8.43, 17 |
| customers with what they spent, 80% of its maximum | 9.31, 25 | 12, 58 | 8.78, 21 | the tool failed | 9.31, 38 | 7.87, 16 | 7.94, 19 | 7.41, 16 |
| next order to pack, 80% of its maximum | 8.35, 20 | 11, 48 | 10, 26 | the tool failed | 10, 43 | 8.60, 17 | 3.92, 13 | 3.48, 9.89 |
| all orders, alone, 10 per second, young shop | 5.18, 6.58 | 5.39, 6.71 | 4.46, 5.50 | 4.83, 7.26 | 4.12, 4.46 | 4.46, 6.26 | 3.34, 3.58 | 3.51, 3.88 |
| checkout, alone, 10 per second, young shop | 18, 21 | 18, 22 | 18, 23 | 19, 26 | 17, 20 | 17, 21 | 3.58, 4.04 | 3.92, 4.42 |
| all orders, alone, 10 per second | 5.13, 6.19 | 5.50, 7.56 | 4.51, 6.01 | 4.64, 6.91 | 4.20, 4.88 | 4.64, 6.84 | 3.34, 3.66 | 3.51, 3.84 |
| order by tracking number, alone, 10 per second, young shop | 3.58, 4.51 | 3.69, 4.29 | 3.77, 4.42 | 4.04, 6.07 | 3.58, 3.96 | 3.73, 5.28 | 3.09, 3.31 | 3.28, 3.55 |
| product page, alone, 10 per second | 3.88, 5.66 | 4.04, 5.39 | 3.18, 3.77 | 3.66, 6.45 | 3.00, 3.44 | 3.18, 4.42 | 2.25, 2.69 | 2.34, 2.91 |
| customers with what they spent, alone, 10 per second, young shop | 5.89, 8.86 | 6.13, 8.35 | 5.78, 7.56 | 6.19, 10 | 5.03, 5.50 | 5.28, 6.58 | 4.04, 4.46 | 4.12, 4.46 |
| checkout, alone, 10 per second | 19, 24 | 18, 22 | 18, 23 | 19, 25 | 17, 20 | 18, 23 | 3.69, 4.08 | 3.77, 4.33 |
| customers with what they spent, alone, 10 per second | 8.18, 11 | 8.27, 10 | 7.79, 11 | 8.10, 11 | 7.34, 8.43 | 7.56, 9.41 | 6.19, 6.91 | 6.26, 6.91 |
| next order to pack, alone, 10 per second | 7.26, 7.94 | 7.56, 8.02 | 7.94, 9.50 | 8.60, 13 | 7.48, 8.43 | 7.79, 8.78 | 3.18, 3.44 | 3.44, 3.77 |
| customers with their latest orders, alone, 10 per second | 12, 16 | 11, 13 | 8.95, 11 | 9.41, 13 | 7.79, 8.60 | 8.02, 9.41 | 6.51, 7.19 | 6.77, 9.04 |
| add to cart, alone, 10 per second, young shop | 7.63, 9.22 | 7.79, 8.60 | 6.98, 8.69 | 7.56, 10 | 6.71, 8.02 | 7.12, 8.60 | 4.55, 4.88 | 4.64, 4.98 |
| category, alone, 10 per second, young shop | 4.04, 6.01 | 4.24, 6.51 | 3.41, 5.08 | 3.88, 6.13 | 3.18, 3.88 | 3.44, 5.95 | 2.38, 2.74 | 2.61, 2.94 |
| next order to pack, alone, 10 per second, young shop | 7.56, 9.22 | 7.63, 9.31 | 7.79, 9.22 | 8.43, 11 | 7.48, 7.94 | 8.10, 11 | 3.28, 3.55 | 3.31, 3.58 |
| product page, alone, 10 per second, young shop | 4.00, 5.95 | 3.84, 5.55 | 3.24, 4.20 | 3.38, 5.13 | 2.85, 3.24 | 3.15, 4.51 | 2.20, 2.46 | 2.25, 2.48 |
| category, alone, 10 per second | 3.92, 5.72 | 4.04, 6.64 | 3.58, 4.55 | 3.77, 6.32 | 3.31, 3.92 | 3.44, 5.03 | 2.53, 2.85 | 2.61, 2.94 |
| my orders, alone, 10 per second | 6.77, 9.41 | 7.05, 9.79 | 5.03, 6.71 | 5.39, 9.89 | 4.55, 5.78 | 5.13, 8.10 | 3.77, 4.51 | 3.84, 4.46 |
| order by tracking number, alone, 10 per second | 3.80, 6.13 | 3.77, 4.74 | 3.77, 4.60 | 4.04, 5.61 | 3.58, 3.96 | 4.08, 5.61 | 3.12, 3.41 | 3.18, 3.51 |
| customers with their latest orders, alone, 10 per second, young shop | 6.64, 8.69 | 6.45, 7.26 | 6.45, 8.02 | 6.91, 9.89 | 5.34, 6.01 | 5.50, 6.32 | 4.42, 6.13 | 4.42, 5.18 |
| add to cart, alone, 10 per second | 7.79, 9.60 | 7.87, 10 | 7.19, 9.22 | 7.48, 10 | 6.64, 8.02 | 7.12, 9.22 | 4.60, 5.23 | 4.78, 5.13 |
| my orders, alone, 10 per second, young shop | 6.32, 8.10 | 6.64, 8.78 | 4.93, 7.26 | 5.03, 7.63 | 4.37, 5.03 | 4.46, 6.07 | 3.55, 3.96 | 3.73, 4.29 |

Maximum throughput: answers per second, and what limited it

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, maximum, 1 ms to the database | 1483, connections | 1439, connections | 1397, app | 1233, app | 1916, connections | 1424, connections | 3672, database | 3487, database |
| whole traffic, maximum, 5 ms to the database | 514, connections | 519, connections | 833, connections | 795, connections | 885, connections | 855, connections | 1401, connections | 1397, connections |
| customers with what they spent, alone, maximum, 1 ms to the database | 766, database | 765, database | 717, database | 635, app | 803, database | 761, database | 868, database | 846, database |
| order by tracking number, alone, maximum, 1 ms to the database | 3585, connections | 3074, app | 2785, app | 2251, app | 3643, app | 3164, app | 4282, connections | 4262, connections |
| product page, alone, maximum, 1 ms to the database | 2517, connections | 2180, app | 2124, app | 1829, app | 2976, app | 2682, app | 6122, database | 6139, database |
| checkout, alone, maximum, 1 ms to the database | 526, connections | 487, connections | 454, app | 402, app | 550, connections | 529, connections | 2807, database | 2858, database |
| add to cart, alone, maximum, 1 ms to the database | 1564, connections | 1313, app | 1306, app | 1044, app | 1592, app | 1493, app | 2666, connections | 2657, connections |
| all orders, alone, maximum, 1 ms to the database | 2234, connections | 1606, app | 1348, app | 1144, app | 2116, app | 1866, app | 3832, connections | 3770, connections |
| next order to pack, alone, maximum, 1 ms to the database | 1373, connections | 1237, app | 1239, app | 991, app | 1475, connections | 1405, connections | 3889, connections | 3952, connections |
| customers with their latest orders, alone, maximum, 1 ms to the database | 190, app | 189, app | 438, app | 378, app | 662, database | 627, database | 787, database | 809, database |
| category, alone, maximum, 1 ms to the database | 1578, database | 1611, connections | 1544, database | 1229, app | 1578, database | 1471, database | 3997, database | 3842, database |
| my orders, alone, maximum, 1 ms to the database | 1422, connections | 1143, app | 1156, app | 968, app | 1573, app | 1395, app | 2856, database | 2772, database |

CPU time of the server in ms for each request

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, maximum, 1 ms to the database | 0.52 | 0.63 | 0.71 | 0.81 | 0.49 | 0.67 | 0.12 | 0.16 |
| whole traffic, maximum, 5 ms to the database | 0.62 | 0.69 | 0.80 | 0.89 | 0.56 | 0.65 | 0.15 | 0.19 |
| customers with what they spent, alone, maximum, 1 ms to the database | 0.68 | 0.82 | 1.27 | 1.56 | 0.79 | 0.97 | 0.30 | 0.34 |
| order by tracking number, alone, maximum, 1 ms to the database | 0.26 | 0.32 | 0.36 | 0.44 | 0.27 | 0.31 | 0.09 | 0.13 |
| product page, alone, maximum, 1 ms to the database | 0.31 | 0.44 | 0.47 | 0.55 | 0.34 | 0.37 | 0.09 | 0.13 |
| checkout, alone, maximum, 1 ms to the database | 1.53 | 1.91 | 2.14 | 2.45 | 1.60 | 1.73 | 0.12 | 0.16 |
| add to cart, alone, maximum, 1 ms to the database | 0.50 | 0.74 | 0.76 | 0.96 | 0.62 | 0.66 | 0.12 | 0.17 |
| all orders, alone, maximum, 1 ms to the database | 0.42 | 0.62 | 0.74 | 0.87 | 0.47 | 0.54 | 0.15 | 0.21 |
| next order to pack, alone, maximum, 1 ms to the database | 0.62 | 0.78 | 0.78 | 1.00 | 0.58 | 0.65 | 0.10 | 0.14 |
| customers with their latest orders, alone, maximum, 1 ms to the database | 5.14 | 5.23 | 2.26 | 2.64 | 1.19 | 1.34 | 0.62 | 0.63 |
| category, alone, maximum, 1 ms to the database | 0.43 | 0.51 | 0.60 | 0.80 | 0.48 | 0.57 | 0.09 | 0.13 |
| my orders, alone, maximum, 1 ms to the database | 0.57 | 0.85 | 0.86 | 1.04 | 0.63 | 0.71 | 0.16 | 0.20 |
| all orders, alone, 10 per second, young shop | 1.23 | 1.61 | 1.86 | 2.38 | 1.32 | 1.76 | 0.52 | 0.55 |
| checkout, alone, 10 per second, young shop | 2.63 | 3.42 | 4.30 | 5.59 | 2.97 | 2.99 | 0.45 | 0.53 |
| all orders, alone, 10 per second | 1.33 | 1.48 | 1.96 | 2.09 | 1.73 | 2.08 | 0.56 | 0.59 |
| order by tracking number, alone, 10 per second, young shop | 0.93 | 0.89 | 1.24 | 1.97 | 0.98 | 0.99 | 0.42 | 0.48 |
| product page, alone, 10 per second | 1.10 | 1.21 | 1.41 | 2.44 | 1.20 | 1.08 | 0.46 | 0.44 |
| customers with what they spent, alone, 10 per second, young shop | 1.77 | 2.16 | 2.87 | 3.56 | 1.68 | 1.72 | 0.67 | 0.64 |
| checkout, alone, 10 per second | 3.04 | 3.16 | 4.36 | 4.93 | 3.07 | 3.91 | 0.42 | 0.44 |
| customers with what they spent, alone, 10 per second | 1.51 | 1.53 | 2.79 | 3.04 | 1.87 | 2.18 | 0.66 | 0.64 |
| next order to pack, alone, 10 per second | 1.30 | 1.63 | 2.05 | 3.75 | 1.60 | 1.58 | 0.42 | 0.47 |
| customers with their latest orders, alone, 10 per second | 5.87 | 4.85 | 3.72 | 4.09 | 2.11 | 1.88 | 1.02 | 0.99 |
| add to cart, alone, 10 per second, young shop | 1.56 | 1.67 | 2.04 | 3.30 | 1.83 | 1.80 | 0.49 | 0.50 |
| category, alone, 10 per second, young shop | 1.14 | 1.52 | 1.69 | 2.47 | 1.30 | 1.68 | 0.40 | 0.45 |
| next order to pack, alone, 10 per second, young shop | 1.55 | 1.81 | 1.93 | 2.70 | 1.48 | 2.40 | 0.43 | 0.43 |
| product page, alone, 10 per second, young shop | 1.22 | 1.07 | 1.47 | 1.66 | 1.11 | 1.24 | 0.45 | 0.43 |
| category, alone, 10 per second | 1.11 | 1.90 | 1.71 | 1.88 | 1.51 | 1.22 | 0.41 | 0.39 |
| my orders, alone, 10 per second | 1.62 | 1.95 | 2.18 | 2.59 | 1.56 | 2.04 | 0.54 | 0.54 |
| order by tracking number, alone, 10 per second | 1.12 | 1.45 | 1.16 | 1.87 | 0.98 | 1.50 | 0.43 | 0.45 |
| customers with their latest orders, alone, 10 per second, young shop | 2.62 | 2.34 | 3.44 | 4.39 | 2.13 | 1.72 | 1.14 | 0.96 |
| add to cart, alone, 10 per second | 1.52 | 2.36 | 2.42 | 3.21 | 1.58 | 1.77 | 0.50 | 0.52 |
| my orders, alone, 10 per second, young shop | 1.36 | 2.03 | 2.17 | 2.46 | 1.65 | 1.47 | 0.52 | 0.56 |

Pauses per minute, and their median length in ms. A pause is a period in which answers took over 30 ms longer than the median of the same request

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, maximum, 1 ms to the database | 5.0, 75 | 60.0, 80 | 40.0, 134 | 80.0, 166 | 35.0, 104 | 45.0, 125 | 0.0 | 0.0 |
| whole traffic, maximum, 5 ms to the database | 0.0 | 0.0 | 70.0, 143 | 85.0, 221 | 55.0, 140 | 65.0, 142 | 0.0 | 0.0 |
| whole traffic, 100 per second | 0.0 | 0.0 | 0.0 | 2.0, 46 | 0.0 | 1.0, 38 | 0.0 | 0.0 |
| whole traffic, 200 per second | 0.0 | 0.0 | 0.0 | 9.0, 61 | 0.0 | 0.0 | 0.0 | 0.0 |
| whole traffic, 400 per second | 0.0 | 7.0, 49 | 0.0 | 23.0, 93 | 0.0 | 3.0, 63 | 0.0 | 1.0, 37 |
| whole traffic, 80% of its maximum | 22.0, 75 | 82.0, 105 | 24.0, 88 | the tool failed | 21.0, 123 | 9.0, 240 | 16.0, 41 | 13.0, 39 |

Faster options: response time in ms, median and 95th percentile, without the option → with it

|  | Prisma 7 7.10.1, Bun, relationJoins | Prisma 7 7.10.1, Node, relationJoins | Prisma 8 8.0.1 (latest), Bun, prepared queries | Prisma 8 8.0.1 (latest), Node, prepared queries | pg 8.23.1, Bun, named statements | pg 8.23.1, Node, named statements |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| my orders, alone, 10 per second | 6.77, 9.41 → 4.93, 8.86 | 7.05, 9.79 → 5.72, 11 | 5.03, 6.71 → 4.16, 6.07 | 5.39, 9.89 → 4.42, 6.91 | 3.77, 4.51 → 3.41, 4.04 | 3.84, 4.46 → 3.62, 4.98 |
| checkout, alone, 10 per second | 19, 24 → 15, 19 | 18, 22 → 16, 21 | 18, 23 → 17, 21 | 19, 25 → 18, 21 | 3.69, 4.08 → 3.41, 4.04 | 3.77, 4.33 → 3.55, 4.88 |
| add to cart, alone, 10 per second, young shop | 7.63, 9.22 → 6.32, 6.98 | 7.79, 8.60 → 6.77, 8.35 | 6.98, 8.69 → 6.64, 9.22 | 7.56, 10 → 6.77, 10 | 4.55, 4.88 → 4.20, 4.55 | 4.64, 4.98 → 4.37, 4.83 |
| category, alone, 10 per second | 3.92, 5.72 → 2.77, 3.66 | 4.04, 6.64 → 3.03, 4.04 | 3.58, 4.55 → 3.12, 5.23 | 3.77, 6.32 → 3.31, 5.50 | 2.53, 2.85 → 2.43, 2.85 | 2.61, 2.94 → 2.53, 2.91 |
| customers with what they spent, alone, 10 per second | 8.18, 11 → left out on purpose | 8.27, 10 → left out on purpose | 7.79, 11 → 6.91, 9.50 | 8.10, 11 → 7.41, 11 | 6.19, 6.91 → 5.95, 6.77 | 6.26, 6.91 → 6.01, 6.98 |
| all orders, alone, 10 per second | 5.13, 6.19 → left out on purpose | 5.50, 7.56 → left out on purpose | 4.51, 6.01 → 3.80, 4.42 | 4.64, 6.91 → 3.92, 6.01 | 3.34, 3.66 → 3.18, 3.66 | 3.51, 3.84 → 3.28, 3.66 |
| order by tracking number, alone, 10 per second, young shop | 3.58, 4.51 → left out on purpose | 3.69, 4.29 → left out on purpose | 3.77, 4.42 → 3.28, 3.62 | 4.04, 6.07 → 3.48, 4.04 | 3.09, 3.31 → 2.94, 3.28 | 3.28, 3.55 → 3.06, 3.28 |
| product page, alone, 10 per second | 3.88, 5.66 → 2.97, 3.92 | 4.04, 5.39 → 3.24, 5.18 | 3.18, 3.77 → 2.56, 3.12 | 3.66, 6.45 → 2.53, 3.18 | 2.25, 2.69 → 2.09, 2.56 | 2.34, 2.91 → 2.16, 2.63 |
| checkout, alone, 10 per second, young shop | 18, 21 → 15, 19 | 18, 22 → 16, 22 | 18, 23 → 17, 20 | 19, 26 → 18, 23 | 3.58, 4.04 → 3.31, 3.73 | 3.92, 4.42 → 3.51, 5.08 |
| next order to pack, alone, 10 per second, young shop | 7.56, 9.22 → left out on purpose | 7.63, 9.31 → left out on purpose | 7.79, 9.22 → 11, 14 | 8.43, 11 → 12, 17 | 3.28, 3.55 → 3.09, 4.00 | 3.31, 3.58 → 3.12, 3.41 |
| order by tracking number, alone, 10 per second | 3.80, 6.13 → left out on purpose | 3.77, 4.74 → left out on purpose | 3.77, 4.60 → 3.41, 4.78 | 4.04, 5.61 → 3.69, 5.23 | 3.12, 3.41 → 3.00, 3.34 | 3.18, 3.51 → 3.12, 3.48 |
| customers with what they spent, alone, 10 per second, young shop | 5.89, 8.86 → left out on purpose | 6.13, 8.35 → left out on purpose | 5.78, 7.56 → 4.78, 5.78 | 6.19, 10 → 5.08, 7.56 | 4.04, 4.46 → 3.73, 4.12 | 4.12, 4.46 → 3.92, 4.42 |
| customers with their latest orders, alone, 10 per second | 12, 16 → 12, 12 | 11, 13 → 13, 21 | 8.95, 11 → 8.02, 10 | 9.41, 13 → 8.35, 11 | 6.51, 7.19 → 6.19, 7.56 | 6.77, 9.04 → 6.64, 8.86 |
| all orders, alone, 10 per second, young shop | 5.18, 6.58 → left out on purpose | 5.39, 6.71 → left out on purpose | 4.46, 5.50 → 3.77, 5.34 | 4.83, 7.26 → 3.96, 4.88 | 3.34, 3.58 → 3.21, 4.29 | 3.51, 3.88 → 3.34, 3.80 |
| my orders, alone, 10 per second, young shop | 6.32, 8.10 → 4.00, 4.98 | 6.64, 8.78 → 4.83, 8.52 | 4.93, 7.26 → 3.77, 4.64 | 5.03, 7.63 → 3.92, 5.13 | 3.55, 3.96 → 3.31, 4.08 | 3.73, 4.29 → 3.34, 4.29 |
| product page, alone, 10 per second, young shop | 4.00, 5.95 → 2.79, 3.48 | 3.84, 5.55 → 3.21, 4.93 | 3.24, 4.20 → 2.41, 3.18 | 3.38, 5.13 → 2.53, 3.00 | 2.20, 2.46 → 2.03, 2.61 | 2.25, 2.48 → 2.07, 2.48 |
| add to cart, alone, 10 per second | 7.79, 9.60 → 6.32, 6.98 | 7.87, 10 → 6.98, 9.22 | 7.19, 9.22 → 6.26, 7.87 | 7.48, 10 → 6.51, 8.60 | 4.60, 5.23 → 4.37, 5.55 | 4.78, 5.13 → 4.33, 4.69 |
| next order to pack, alone, 10 per second | 7.26, 7.94 → left out on purpose | 7.56, 8.02 → left out on purpose | 7.94, 9.50 → 42, 63 | 8.60, 13 → 41, 48 | 3.18, 3.44 → 3.18, 4.60 | 3.44, 3.77 → 3.18, 3.48 |
| category, alone, 10 per second, young shop | 4.04, 6.01 → 2.82, 4.46 | 4.24, 6.51 → 3.34, 5.72 | 3.41, 5.08 → 2.53, 3.96 | 3.88, 6.13 → 2.69, 4.04 | 2.38, 2.74 → 2.14, 3.00 | 2.61, 2.94 → 2.27, 4.04 |
| customers with their latest orders, alone, 10 per second, young shop | 6.64, 8.69 → 6.07, 7.41 | 6.45, 7.26 → 6.51, 9.69 | 6.45, 8.02 → 5.66, 7.26 | 6.91, 9.89 → 5.89, 8.60 | 4.42, 6.13 → 4.04, 4.55 | 4.42, 5.18 → 4.08, 4.60 |

Faster options: maximum throughput in answers per second, and what limited it, without the option → with it

|  | Prisma 7 7.10.1, Bun, relationJoins | Prisma 7 7.10.1, Node, relationJoins | Prisma 8 8.0.1 (latest), Bun, prepared queries | Prisma 8 8.0.1 (latest), Node, prepared queries | pg 8.23.1, Bun, named statements | pg 8.23.1, Node, named statements |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, maximum, 1 ms to the database | 1483, connections → 1909, database | 1439, connections → 1698, database | 1397, app → 2182, connections | 1233, app → 1757, app | 3672, database → 4299, connections | 3487, database → 4316, connections |
| whole traffic, maximum, 5 ms to the database | 514, connections → 890, connections | 519, connections → 860, connections | 833, connections → 904, connections | 795, connections → 848, connections | 1401, connections → 1438, connections | 1397, connections → 1430, connections |
| customers with what they spent, alone, maximum, 1 ms to the database | 766, database → left out on purpose | 765, database → left out on purpose | 717, database → 870, database | 635, app → 735, connections | 868, database → 890, database | 846, database → 942, database |
| next order to pack, alone, maximum, 1 ms to the database | 1373, connections → left out on purpose | 1237, app → left out on purpose | 1239, app → 60, database | 991, app → 60, database | 3889, connections → 4186, connections | 3952, connections → 4166, connections |
| my orders, alone, maximum, 1 ms to the database | 1422, connections → 1275, database | 1143, app → 1181, database | 1156, app → 1987, connections | 968, app → 1435, app | 2856, database → 3010, connections | 2772, database → 3067, connections |
| order by tracking number, alone, maximum, 1 ms to the database | 3585, connections → left out on purpose | 3074, app → left out on purpose | 2785, app → 4208, connections | 2251, app → 3162, app | 4282, connections → 4441, connections | 4262, connections → 4379, connections |
| checkout, alone, maximum, 1 ms to the database | 526, connections → 665, connections | 487, connections → 550, connections | 454, app → 513, connections | 402, app → 427, app | 2807, database → 3978, connections | 2858, database → 3932, connections |
| add to cart, alone, maximum, 1 ms to the database | 1564, connections → 1970, connections | 1313, app → 1597, app | 1306, app → 1834, connections | 1044, app → 1420, app | 2666, connections → 2903, connections | 2657, connections → 2866, connections |
| category, alone, maximum, 1 ms to the database | 1578, database → 1890, database | 1611, connections → 1773, database | 1544, database → 1640, database | 1229, app → 1377, database | 3997, database → 4450, database | 3842, database → 4701, database |
| all orders, alone, maximum, 1 ms to the database | 2234, connections → left out on purpose | 1606, app → left out on purpose | 1348, app → 2228, app | 1144, app → 1525, app | 3832, connections → 4100, connections | 3770, connections → 3955, connections |
| customers with their latest orders, alone, maximum, 1 ms to the database | 190, app → 265, database | 189, app → 255, database | 438, app → 570, app | 378, app → 394, app | 787, database → 794, database | 809, database → 794, database |
| product page, alone, maximum, 1 ms to the database | 2517, connections → 3839, database | 2180, app → 3384, database | 2124, app → 4655, app | 1829, app → 3379, app | 6122, database → 7883, connections | 6139, database → 7496, connections |

Faster options: CPU time of the server in ms for each request, without the option → with it

|  | Prisma 7 7.10.1, Bun, relationJoins | Prisma 7 7.10.1, Node, relationJoins | Prisma 8 8.0.1 (latest), Bun, prepared queries | Prisma 8 8.0.1 (latest), Node, prepared queries | pg 8.23.1, Bun, named statements | pg 8.23.1, Node, named statements |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, maximum, 1 ms to the database | 0.52 → 0.30 | 0.63 → 0.45 | 0.71 → 0.40 | 0.81 → 0.54 | 0.12 → 0.11 | 0.16 → 0.15 |
| whole traffic, maximum, 5 ms to the database | 0.62 → 0.34 | 0.69 → 0.48 | 0.80 → 0.47 | 0.89 → 0.62 | 0.15 → 0.14 | 0.19 → 0.18 |
| customers with what they spent, alone, maximum, 1 ms to the database | 0.68 → left out on purpose | 0.82 → left out on purpose | 1.27 → 0.88 | 1.56 → 1.22 | 0.30 → 0.28 | 0.34 → 0.37 |
| next order to pack, alone, maximum, 1 ms to the database | 0.62 → left out on purpose | 0.78 → left out on purpose | 0.78 → 1.23 | 1.00 → 1.30 | 0.10 → 0.10 | 0.14 → 0.14 |
| my orders, alone, maximum, 1 ms to the database | 0.57 → 0.38 | 0.85 → 0.57 | 0.86 → 0.47 | 1.04 → 0.69 | 0.16 → 0.16 | 0.20 → 0.20 |
| order by tracking number, alone, maximum, 1 ms to the database | 0.26 → left out on purpose | 0.32 → left out on purpose | 0.36 → 0.21 | 0.44 → 0.31 | 0.09 → 0.09 | 0.13 → 0.14 |
| checkout, alone, maximum, 1 ms to the database | 1.53 → 1.13 | 1.91 → 1.71 | 2.14 → 1.85 | 2.45 → 2.30 | 0.12 → 0.10 | 0.16 → 0.14 |
| add to cart, alone, maximum, 1 ms to the database | 0.50 → 0.39 | 0.74 → 0.61 | 0.76 → 0.51 | 0.96 → 0.70 | 0.12 → 0.12 | 0.17 → 0.17 |
| category, alone, maximum, 1 ms to the database | 0.43 → 0.26 | 0.51 → 0.39 | 0.60 → 0.37 | 0.80 → 0.58 | 0.09 → 0.09 | 0.13 → 0.12 |
| all orders, alone, maximum, 1 ms to the database | 0.42 → left out on purpose | 0.62 → left out on purpose | 0.74 → 0.45 | 0.87 → 0.66 | 0.15 → 0.16 | 0.21 → 0.22 |
| customers with their latest orders, alone, maximum, 1 ms to the database | 5.14 → 0.97 | 5.23 → 1.31 | 2.26 → 1.72 | 2.64 → 2.49 | 0.62 → 0.56 | 0.63 → 0.66 |
| product page, alone, maximum, 1 ms to the database | 0.31 → 0.20 | 0.44 → 0.27 | 0.47 → 0.21 | 0.55 → 0.30 | 0.09 → 0.09 | 0.13 → 0.13 |
| my orders, alone, 10 per second | 1.62 → 1.20 | 1.95 → 1.55 | 2.18 → 1.64 | 2.59 → 1.37 | 0.54 → 0.53 | 0.54 → 0.59 |
| checkout, alone, 10 per second | 3.04 → 2.18 | 3.16 → 3.11 | 4.36 → 3.83 | 4.93 → 3.49 | 0.42 → 0.50 | 0.44 → 0.55 |
| add to cart, alone, 10 per second, young shop | 1.56 → 1.21 | 1.67 → 1.77 | 2.04 → 2.00 | 3.30 → 3.04 | 0.49 → 0.50 | 0.50 → 0.54 |
| category, alone, 10 per second | 1.11 → 0.81 | 1.90 → 0.99 | 1.71 → 1.29 | 1.88 → 1.48 | 0.41 → 0.46 | 0.39 → 0.42 |
| customers with what they spent, alone, 10 per second | 1.51 → left out on purpose | 1.53 → left out on purpose | 2.79 → 2.10 | 3.04 → 2.41 | 0.66 → 0.68 | 0.64 → 0.66 |
| all orders, alone, 10 per second | 1.33 → left out on purpose | 1.48 → left out on purpose | 1.96 → 1.57 | 2.09 → 1.61 | 0.56 → 0.57 | 0.59 → 0.57 |
| order by tracking number, alone, 10 per second, young shop | 0.93 → left out on purpose | 0.89 → left out on purpose | 1.24 → 0.89 | 1.97 → 0.88 | 0.42 → 0.48 | 0.48 → 0.47 |
| product page, alone, 10 per second | 1.10 → 0.84 | 1.21 → 0.95 | 1.41 → 1.01 | 2.44 → 1.11 | 0.46 → 0.46 | 0.44 → 0.45 |
| checkout, alone, 10 per second, young shop | 2.63 → 2.63 | 3.42 → 3.46 | 4.30 → 3.34 | 5.59 → 4.17 | 0.45 → 0.43 | 0.53 → 0.56 |
| next order to pack, alone, 10 per second, young shop | 1.55 → left out on purpose | 1.81 → left out on purpose | 1.93 → 1.92 | 2.70 → 3.17 | 0.43 → 0.50 | 0.43 → 0.45 |
| order by tracking number, alone, 10 per second | 1.12 → left out on purpose | 1.45 → left out on purpose | 1.16 → 1.00 | 1.87 → 1.13 | 0.43 → 0.45 | 0.45 → 0.49 |
| customers with what they spent, alone, 10 per second, young shop | 1.77 → left out on purpose | 2.16 → left out on purpose | 2.87 → 2.27 | 3.56 → 2.57 | 0.67 → 0.64 | 0.64 → 0.67 |
| customers with their latest orders, alone, 10 per second | 5.87 → 1.45 | 4.85 → 3.01 | 3.72 → 3.00 | 4.09 → 3.16 | 1.02 → 1.00 | 0.99 → 1.14 |
| all orders, alone, 10 per second, young shop | 1.23 → left out on purpose | 1.61 → left out on purpose | 1.86 → 1.49 | 2.38 → 1.50 | 0.52 → 0.58 | 0.55 → 0.60 |
| my orders, alone, 10 per second, young shop | 1.36 → 1.01 | 2.03 → 1.85 | 2.17 → 1.23 | 2.46 → 1.46 | 0.52 → 0.61 | 0.56 → 0.57 |
| product page, alone, 10 per second, young shop | 1.22 → 1.05 | 1.07 → 1.15 | 1.47 → 0.94 | 1.66 → 0.86 | 0.45 → 0.50 | 0.43 → 0.45 |
| add to cart, alone, 10 per second | 1.52 → 1.12 | 2.36 → 1.97 | 2.42 → 1.54 | 3.21 → 1.78 | 0.50 → 0.57 | 0.52 → 0.50 |
| next order to pack, alone, 10 per second | 1.30 → left out on purpose | 1.63 → left out on purpose | 2.05 → 2.02 | 3.75 → 2.25 | 0.42 → 0.46 | 0.47 → 0.45 |
| category, alone, 10 per second, young shop | 1.14 → 0.97 | 1.52 → 1.75 | 1.69 → 1.10 | 2.47 → 1.26 | 0.40 → 0.48 | 0.45 → 0.55 |
| customers with their latest orders, alone, 10 per second, young shop | 2.62 → 1.62 | 2.34 → 2.10 | 3.44 → 3.18 | 4.39 → 3.15 | 1.14 → 1.01 | 0.96 → 0.97 |

Other ways of a single request: response time in ms, median and 95th percentile, the main way → this way

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| one statement: next order to pack, alone, 10 per second, young shop | 7.56, 9.22 → 3.88, 7.63 | 7.63, 9.31 → 4.12, 5.61 | 7.79, 9.22 → 4.20, 5.03 | 8.43, 11 → 4.51, 6.64 | 7.48, 7.94 → 3.84, 4.20 | 8.10, 11 → 4.04, 5.50 |  |  |
| one statement: next order to pack, alone, 10 per second | 7.26, 7.94 → 3.80, 5.44 | 7.56, 8.02 → 4.00, 5.34 | 7.94, 9.50 → 4.33, 5.50 | 8.60, 13 → 4.37, 6.32 | 7.48, 8.43 → 3.92, 4.33 | 7.79, 8.78 → 4.37, 5.78 |  |  |
| fewer calls: checkout, alone, 10 per second, young shop | 18, 21 → 15, 20 | 18, 22 → 14, 17 | 18, 23 → 13, 15 | 19, 26 → 13, 16 | 17, 20 → 12, 13 | 17, 21 → 13, 15 |  |  |
| links counted: category, alone, 10 per second, young shop | 4.04, 6.01 → 3.92, 5.84 | 4.24, 6.51 → 3.96, 5.18 | 3.41, 5.08 → 3.24, 3.88 | 3.88, 6.13 → 3.55, 4.74 | 3.18, 3.88 → 3.00, 4.12 | 3.44, 5.95 → 3.48, 5.23 |  |  |
| links counted: category, alone, 10 per second | 3.92, 5.72 → 4.12, 7.12 | 4.04, 6.64 → 4.20, 6.58 | 3.58, 4.55 → 3.44, 4.98 | 3.77, 6.32 → 3.66, 4.98 | 3.31, 3.92 → 3.21, 3.92 | 3.44, 5.03 → 3.48, 5.55 |  |  |
| fewer calls: checkout, alone, 10 per second | 19, 24 → 15, 17 | 18, 22 → 15, 18 | 18, 23 → 13, 15 | 19, 25 → 13, 18 | 17, 20 → 12, 13 | 18, 23 → 12, 15 |  |  |
| same steps as Prisma: checkout, alone, 10 per second, young shop |  |  |  |  |  |  | 3.58, 4.04 → 13, 15 | 3.92, 4.42 → 13, 16 |
| same steps as Prisma: checkout, alone, 10 per second |  |  |  |  |  |  | 3.69, 4.08 → 13, 15 | 3.77, 4.33 → 13, 16 |

Other ways of a single request: maximum throughput in answers per second, and what limited it, the main way → this way

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| links counted: category, alone, maximum, 1 ms to the database | 1578, database → 2347, connections | 1611, connections → 1880, app | 1544, database → 1663, app | 1229, app → 1300, app | 1578, database → 2256, app | 1471, database → 1932, app |  |  |
| one statement: next order to pack, alone, maximum, 1 ms to the database | 1373, connections → 3621, connections | 1237, app → 3266, app | 1239, app → 2120, app | 991, app → 1772, app | 1475, connections → 3039, app | 1405, connections → 2768, app |  |  |
| fewer calls: checkout, alone, maximum, 1 ms to the database | 526, connections → 622, connections | 487, connections → 557, app | 454, app → 654, app | 402, app → 569, app | 550, connections → 819, connections | 529, connections → 745, connections |  |  |
| same steps as Prisma: checkout, alone, maximum, 1 ms to the database |  |  |  |  |  |  | 2807, database → 821, connections | 2858, database → 828, connections |

Other ways of a single request: CPU time of the server in ms for each request, the main way → this way

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| links counted: category, alone, maximum, 1 ms to the database | 0.43 → 0.33 | 0.51 → 0.51 | 0.60 → 0.60 | 0.80 → 0.77 | 0.48 → 0.43 | 0.57 → 0.51 |  |  |
| one statement: next order to pack, alone, maximum, 1 ms to the database | 0.62 → 0.23 | 0.78 → 0.30 | 0.78 → 0.47 | 1.00 → 0.56 | 0.58 → 0.33 | 0.65 → 0.36 |  |  |
| fewer calls: checkout, alone, maximum, 1 ms to the database | 1.53 → 1.39 | 1.91 → 1.72 | 2.14 → 1.49 | 2.45 → 1.73 | 1.60 → 1.06 | 1.73 → 1.25 |  |  |
| one statement: next order to pack, alone, 10 per second, young shop | 1.55 → 1.20 | 1.81 → 1.30 | 1.93 → 1.53 | 2.70 → 2.62 | 1.48 → 1.10 | 2.40 → 1.12 |  |  |
| one statement: next order to pack, alone, 10 per second | 1.30 → 0.92 | 1.63 → 1.16 | 2.05 → 1.54 | 3.75 → 1.59 | 1.60 → 1.12 | 1.58 → 1.44 |  |  |
| fewer calls: checkout, alone, 10 per second, young shop | 2.63 → 3.05 | 3.42 → 2.85 | 4.30 → 3.25 | 5.59 → 3.52 | 2.97 → 2.66 | 2.99 → 3.30 |  |  |
| links counted: category, alone, 10 per second, young shop | 1.14 → 1.22 | 1.52 → 1.20 | 1.69 → 1.71 | 2.47 → 1.81 | 1.30 → 1.40 | 1.68 → 1.52 |  |  |
| links counted: category, alone, 10 per second | 1.11 → 1.41 | 1.90 → 1.97 | 1.71 → 1.97 | 1.88 → 1.89 | 1.51 → 1.44 | 1.22 → 1.45 |  |  |
| fewer calls: checkout, alone, 10 per second | 3.04 → 2.56 | 3.16 → 3.40 | 4.36 → 2.87 | 4.93 → 3.99 | 3.07 → 2.33 | 3.91 → 2.26 |  |  |
| same steps as Prisma: checkout, alone, maximum, 1 ms to the database |  |  |  |  |  |  | 0.12 → 0.31 | 0.16 → 0.38 |
| same steps as Prisma: checkout, alone, 10 per second, young shop |  |  |  |  |  |  | 0.45 → 0.74 | 0.53 → 0.90 |
| same steps as Prisma: checkout, alone, 10 per second |  |  |  |  |  |  | 0.42 → 0.70 | 0.44 → 0.86 |

In the whole traffic, Prisma 8 8.0.1 (latest) with prepared queries sends "next order to pack" as without the option, because the option makes it slower. Alone, it is measured with the option.

The young shop has 5000 customers with 10 orders each on average. The grown shop has 10000 customers with 50 orders each on average. Rows are from the grown shop, unless they or their title say otherwise.

Queries of each request, in both shops: their number, and how many of them stand in the longest chain in which each waits for the one before. `BEGIN`, `COMMIT` and the one that looks up the session count, too

|  | pg 8.23.1 | pg 8.23.1, named statements | Prisma 7 7.10.1 | Prisma 7 7.10.1, relationJoins | Prisma 8 8.0.1 (latest) | Prisma 8 8.0.1 (latest), prepared queries | Prisma 8 8.1.0-dev.51 (dev) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| product page | 1, 1 | 1, 1 | 3, 2 | 1, 1 | 1, 1 | 1, 1 | 1, 1 |
| category | 1, 1 | 1, 1 | 3, 2 | 2, 1 | 2, 1 | 2, 1 | 2, 1 |
| add to cart, not yet in it | 3, 3 | 3, 3 | 5, 5 | 4, 4 | 4, 4 | 4, 4 | 4, 4 |
| add to cart, already in it | 3, 3 | 3, 3 | 5, 5 | 4, 4 | 5, 5 | 5, 5 | 5, 5 |
| my orders | 2, 2 | 2, 2 | 5, 4 | 3, 2 | 3, 2 | 3, 2 | 3, 2 |
| checkout, 1 item | 2, 2 | 2, 2 | 11, 11 | 9, 9 | 10, 10 | 10, 10 | 10, 10 |
| checkout, 2 items | 2, 2 | 2, 2 | 12, 12 | 10, 10 | 11, 11 | 11, 11 | 11, 11 |
| checkout, 3 items | 2, 2 | 2, 2 | 13, 13 | 11, 11 | 12, 12 | 12, 12 | 12, 12 |
| checkout, 4 items | 2, 2 | 2, 2 | 14, 14 | 12, 12 | 13, 13 | 13, 13 | 13, 13 |
| checkout, 5 items | 2, 2 | 2, 2 | 15, 15 | 13, 13 | 14, 14 | 14, 14 | 14, 14 |
| checkout, same steps as Prisma, 1 item | 8, 8 |  |  |  |  |  |  |
| checkout, same steps as Prisma, 2 items | 9, 9 |  |  |  |  |  |  |
| checkout, same steps as Prisma, 3 items | 10, 10 |  |  |  |  |  |  |
| checkout, same steps as Prisma, 4 items | 11, 11 |  |  |  |  |  |  |
| checkout, same steps as Prisma, 5 items | 12, 12 |  |  |  |  |  |  |
| customers with their latest orders | 2, 2 | 2, 2 | 3, 3 | 2, 2 | 2, 2 | 2, 2 | 2, 2 |
| customers with what they spent | 2, 2 | 2, 2 | 3, 3 | 3, 3 | 2, 2 | 2, 2 | 2, 2 |
| next order to pack | 2, 2 | 2, 2 | 5, 5 | 5, 5 | 5, 5 | 5, 5 | 5, 5 |
| all orders | 2, 2 | 2, 2 | 3, 3 | 3, 3 | 2, 2 | 2, 2 | 2, 2 |
| order by tracking number | 2, 2 | 2, 2 | 2, 2 | 2, 2 | 2, 2 | 2, 2 | 2, 2 |
| category, links counted |  |  | 3, 2 |  | 2, 1 |  | 2, 1 |
| checkout, fewer calls, 1 item |  |  | 10, 10 |  | 8, 8 |  | 8, 8 |
| checkout, fewer calls, 2 items |  |  | 10, 10 |  | 8, 8 |  | 8, 8 |
| checkout, fewer calls, 3 items |  |  | 10, 10 |  | 8, 8 |  | 8, 8 |
| checkout, fewer calls, 4 items |  |  | 10, 10 |  | 8, 8 |  | 8, 8 |
| checkout, fewer calls, 5 items |  |  | 10, 10 |  | 8, 8 |  | 8, 8 |
| next order to pack, one statement |  |  | 2, 2 |  | 2, 2 |  | 2, 2 |

Rows that the database looked at for each request → rows that it returned, and their bytes. Some ways pack related records into one row, so these rows can't be compared between tools

|  | pg 8.23.1, Bun | pg 8.23.1, named statements, Bun | pg 8.23.1, named statements, Node | pg 8.23.1, Node | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 7 7.10.1, relationJoins, Bun | Prisma 7 7.10.1, relationJoins, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.0.1 (latest), prepared queries, Bun | Prisma 8 8.0.1 (latest), prepared queries, Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| product page | 48 → 1, 2778 bytes | 48 → 1, 2778 bytes | 48 → 1, 2778 bytes | 48 → 1, 2778 bytes | 48 → 8, 2425 bytes | 48 → 8, 2425 bytes | 48 → 1, 2861 bytes | 48 → 1, 2861 bytes | 48 → 1, 2896 bytes | 48 → 1, 2896 bytes | 48 → 1, 2896 bytes | 48 → 1, 2896 bytes | 48 → 1, 2896 bytes | 48 → 1, 2896 bytes |
| category | 579 → 1, 3641 bytes | 579 → 1, 3641 bytes | 579 → 1, 3641 bytes | 579 → 1, 3641 bytes | 7670 → 41, 2859 bytes | 7670 → 41, 2859 bytes | 7799 → 21, 2779 bytes | 7799 → 21, 2779 bytes | 8380 → 21, 2819 bytes | 8380 → 21, 2819 bytes | 8380 → 21, 2819 bytes | 8380 → 21, 2819 bytes | 8380 → 21, 2819 bytes | 8380 → 21, 2819 bytes |
| add to cart, not yet in it | 6 → 3, 253 bytes | 6 → 3, 253 bytes | 6 → 3, 253 bytes | 6 → 3, 253 bytes | 6 → 7, 276 bytes | 6 → 7, 276 bytes | 6 → 5, 294 bytes | 6 → 5, 294 bytes | 6 → 4, 272 bytes | 6 → 4, 272 bytes | 6 → 4, 272 bytes | 6 → 4, 272 bytes | 6 → 4, 272 bytes | 6 → 4, 272 bytes |
| add to cart, already in it | 4 → 2, 174 bytes | 4 → 2, 174 bytes | 4 → 2, 174 bytes | 4 → 2, 174 bytes | 4 → 5, 208 bytes | 4 → 5, 208 bytes | 4 → 4, 217 bytes | 4 → 4, 217 bytes | 5 → 3, 191 bytes | 5 → 3, 191 bytes | 5 → 3, 191 bytes | 5 → 3, 191 bytes | 5 → 3, 191 bytes | 5 → 3, 191 bytes |
| my orders | 173 → 11, 3976 bytes | 173 → 11, 3976 bytes | 173 → 11, 3976 bytes | 173 → 11, 3976 bytes | 173 → 74, 3331 bytes | 173 → 74, 3331 bytes | 415 → 12, 3774 bytes | 415 → 12, 3774 bytes | 173 → 12, 3991 bytes | 173 → 12, 3991 bytes | 173 → 12, 3991 bytes | 173 → 12, 3991 bytes | 173 → 12, 3991 bytes | 173 → 12, 3991 bytes |
| checkout, 1 item | 5 → 2, 165 bytes | 5 → 2, 165 bytes | 5 → 2, 165 bytes | 5 → 2, 165 bytes | 7 → 8, 310 bytes | 7 → 8, 310 bytes | 7 → 6, 348 bytes | 7 → 6, 348 bytes | 6 → 3, 305 bytes | 6 → 3, 305 bytes | 6 → 3, 305 bytes | 6 → 3, 305 bytes | 6 → 3, 305 bytes | 6 → 3, 304 bytes |
| checkout, 2 items | 8 → 2, 165 bytes | 8 → 2, 165 bytes | 8 → 2, 165 bytes | 8 → 2, 165 bytes | 11 → 10, 357 bytes | 11 → 10, 357 bytes | 11 → 6, 429 bytes | 11 → 6, 428 bytes | 10 → 3, 396 bytes | 10 → 3, 396 bytes | 10 → 3, 396 bytes | 10 → 3, 396 bytes | 10 → 3, 396 bytes | 10 → 3, 396 bytes |
| checkout, 3 items | 11 → 2, 164 bytes | 11 → 2, 164 bytes | 11 → 2, 164 bytes | 11 → 2, 164 bytes | 15 → 13, 417 bytes | 15 → 13, 417 bytes | 15 → 7, 523 bytes | 15 → 7, 522 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes |
| checkout, 4 items | 14 → 2, 165 bytes | 14 → 2, 165 bytes | 14 → 2, 165 bytes | 14 → 2, 165 bytes | 19 → 16, 483 bytes | 19 → 16, 483 bytes | 19 → 8, 623 bytes | 19 → 8, 623 bytes | 18 → 3, 574 bytes | 18 → 3, 574 bytes | 18 → 3, 574 bytes | 18 → 3, 574 bytes | 18 → 3, 574 bytes | 18 → 3, 574 bytes |
| checkout, 5 items | 17 → 2, 165 bytes | 17 → 2, 165 bytes | 17 → 2, 165 bytes | 17 → 2, 165 bytes | 23 → 19, 547 bytes | 23 → 19, 547 bytes | 23 → 9, 721 bytes | 23 → 9, 721 bytes | 22 → 3, 664 bytes | 22 → 3, 664 bytes | 22 → 3, 664 bytes | 22 → 3, 664 bytes | 22 → 3, 664 bytes | 22 → 3, 664 bytes |
| checkout, same steps as Prisma, 1 item | 6 → 3, 214 bytes |  |  | 6 → 3, 214 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 2 items | 10 → 4, 260 bytes |  |  | 10 → 4, 260 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 3 items | 14 → 5, 306 bytes |  |  | 14 → 5, 306 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 4 items | 18 → 6, 353 bytes |  |  | 18 → 6, 353 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 5 items | 22 → 7, 399 bytes |  |  | 22 → 7, 399 bytes |  |  |  |  |  |  |  |  |  |  |
| customers with their latest orders | 2551 → 51, 25098 bytes | 2551 → 51, 25098 bytes | 2551 → 51, 25098 bytes | 2551 → 51, 25098 bytes | 2551 → 2551, 234885 bytes | 2551 → 2551, 234885 bytes | 2551 → 51, 26403 bytes | 2551 → 51, 26403 bytes | 2551 → 51, 26808 bytes | 2551 → 51, 26808 bytes | 2551 → 51, 26808 bytes | 2551 → 51, 26808 bytes | 2551 → 51, 26808 bytes | 2551 → 51, 26808 bytes |
| customers with what they spent | 2551 → 51, 8363 bytes | 2551 → 51, 8363 bytes | 2551 → 51, 8363 bytes | 2551 → 51, 8363 bytes | 2551 → 96, 7988 bytes | 2551 → 96, 7988 bytes | 2551 → 96, 7988 bytes | 2551 → 96, 7988 bytes | 5051 → 51, 9768 bytes | 5051 → 51, 9768 bytes | 5051 → 51, 9768 bytes | 5051 → 51, 9768 bytes | 5051 → 51, 9768 bytes | 5051 → 51, 9768 bytes |
| next order to pack | 3 → 2, 174 bytes | 3 → 2, 174 bytes | 3 → 2, 174 bytes | 3 → 2, 174 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes | 400015 → 3, 191 bytes | 400015 → 3, 191 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes |
| all orders | 41 → 21, 2966 bytes | 41 → 21, 2966 bytes | 41 → 21, 2966 bytes | 41 → 21, 2966 bytes | 43 → 41, 2802 bytes | 43 → 41, 2802 bytes | 43 → 41, 2802 bytes | 43 → 41, 2802 bytes | 41 → 21, 3006 bytes | 41 → 21, 3006 bytes | 41 → 21, 3006 bytes | 41 → 21, 3006 bytes | 41 → 21, 3006 bytes | 41 → 21, 3006 bytes |
| order by tracking number | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes |
| product page, young shop | 12 → 1, 2713 bytes | 12 → 1, 2713 bytes | 12 → 1, 2713 bytes | 12 → 1, 2713 bytes | 12 → 8, 2360 bytes | 12 → 8, 2360 bytes | 12 → 1, 2796 bytes | 12 → 1, 2796 bytes | 12 → 1, 2831 bytes | 12 → 1, 2831 bytes | 12 → 1, 2831 bytes | 12 → 1, 2831 bytes | 12 → 1, 2831 bytes | 12 → 1, 2831 bytes |
| category, young shop | 179 → 1, 3598 bytes | 179 → 1, 3598 bytes | 179 → 1, 3598 bytes | 179 → 1, 3598 bytes | 1854 → 41, 2776 bytes | 1854 → 41, 2776 bytes | 1978 → 21, 2736 bytes | 1978 → 21, 2736 bytes | 2018 → 21, 2776 bytes | 2018 → 21, 2776 bytes | 1979 → 21, 2776 bytes | 1979 → 21, 2776 bytes | 2018 → 21, 2776 bytes | 2018 → 21, 2776 bytes |
| add to cart, not yet in it, young shop | 6 → 3, 246 bytes | 6 → 3, 246 bytes | 6 → 3, 246 bytes | 6 → 3, 246 bytes | 6 → 7, 264 bytes | 6 → 7, 264 bytes | 6 → 5, 284 bytes | 6 → 5, 284 bytes | 6 → 4, 264 bytes | 6 → 4, 264 bytes | 6 → 4, 264 bytes | 6 → 4, 264 bytes | 6 → 4, 264 bytes | 6 → 4, 264 bytes |
| add to cart, already in it, young shop | 4 → 2, 170 bytes | 4 → 2, 170 bytes | 4 → 2, 170 bytes | 4 → 2, 170 bytes | 4 → 5, 200 bytes | 4 → 5, 200 bytes | 4 → 4, 210 bytes | 4 → 4, 210 bytes | 5 → 3, 186 bytes | 5 → 3, 186 bytes | 5 → 3, 186 bytes | 5 → 3, 186 bytes | 5 → 3, 186 bytes | 5 → 3, 186 bytes |
| my orders, young shop | 93 → 11, 4424 bytes | 93 → 11, 4424 bytes | 93 → 11, 4424 bytes | 93 → 11, 4424 bytes | 93 → 82, 3575 bytes | 93 → 82, 3575 bytes | 103 → 12, 4202 bytes | 103 → 12, 4202 bytes | 93 → 12, 4447 bytes | 93 → 12, 4447 bytes | 93 → 12, 4447 bytes | 93 → 12, 4447 bytes | 93 → 12, 4447 bytes | 93 → 12, 4447 bytes |
| checkout, 1 item, young shop | 5 → 2, 162 bytes | 5 → 2, 163 bytes | 5 → 2, 162 bytes | 5 → 2, 163 bytes | 7 → 8, 303 bytes | 7 → 8, 302 bytes | 7 → 6, 342 bytes | 7 → 6, 342 bytes | 6 → 3, 302 bytes | 6 → 3, 302 bytes | 6 → 3, 302 bytes | 6 → 3, 302 bytes | 6 → 3, 302 bytes | 6 → 3, 302 bytes |
| checkout, 2 items, young shop | 8 → 2, 163 bytes | 8 → 2, 161 bytes | 8 → 2, 163 bytes | 8 → 2, 163 bytes | 11 → 10, 348 bytes | 11 → 10, 348 bytes | 11 → 6, 422 bytes | 11 → 6, 422 bytes | 10 → 3, 392 bytes | 10 → 3, 392 bytes | 10 → 3, 392 bytes | 10 → 3, 392 bytes | 10 → 3, 392 bytes | 10 → 3, 392 bytes |
| checkout, 3 items, young shop | 11 → 2, 163 bytes | 11 → 2, 162 bytes | 11 → 2, 163 bytes | 11 → 2, 163 bytes | 15 → 13, 409 bytes | 15 → 13, 409 bytes | 15 → 7, 519 bytes | 15 → 7, 519 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 481 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes |
| checkout, 4 items, young shop | 14 → 2, 164 bytes | 14 → 2, 164 bytes | 14 → 2, 163 bytes | 14 → 2, 164 bytes | 19 → 16, 473 bytes | 19 → 16, 473 bytes | 19 → 8, 616 bytes | 19 → 8, 617 bytes | 18 → 3, 573 bytes | 18 → 3, 573 bytes | 18 → 3, 573 bytes | 18 → 3, 573 bytes | 18 → 3, 573 bytes | 18 → 3, 573 bytes |
| checkout, 5 items, young shop | 17 → 2, 164 bytes | 17 → 2, 162 bytes | 17 → 2, 164 bytes | 17 → 2, 164 bytes | 23 → 19, 535 bytes | 23 → 19, 534 bytes | 23 → 9, 714 bytes | 23 → 9, 714 bytes | 22 → 3, 663 bytes | 22 → 3, 663 bytes | 22 → 3, 663 bytes | 22 → 3, 663 bytes | 22 → 3, 663 bytes | 22 → 3, 663 bytes |
| checkout, same steps as Prisma, 1 item, young shop | 6 → 3, 210 bytes |  |  | 6 → 3, 211 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 2 items, young shop | 10 → 4, 251 bytes |  |  | 10 → 4, 251 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 3 items, young shop | 14 → 5, 295 bytes |  |  | 14 → 5, 295 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 4 items, young shop | 18 → 6, 338 bytes |  |  | 18 → 6, 338 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 5 items, young shop | 22 → 7, 385 bytes |  |  | 22 → 7, 386 bytes |  |  |  |  |  |  |  |  |  |  |
| customers with their latest orders, young shop | 551 → 51, 23673 bytes | 551 → 51, 23673 bytes | 551 → 51, 23673 bytes | 551 → 51, 23673 bytes | 551 → 551, 52359 bytes | 551 → 551, 52359 bytes | 551 → 51, 24843 bytes | 551 → 51, 24843 bytes | 551 → 51, 25203 bytes | 551 → 51, 25203 bytes | 551 → 51, 25203 bytes | 551 → 51, 25203 bytes | 551 → 51, 25203 bytes | 551 → 51, 25203 bytes |
| customers with what they spent, young shop | 551 → 51, 8285 bytes | 551 → 51, 8285 bytes | 551 → 51, 8285 bytes | 551 → 51, 8285 bytes | 551 → 96, 7910 bytes | 551 → 96, 7910 bytes | 551 → 96, 7910 bytes | 551 → 96, 7910 bytes | 1051 → 51, 9690 bytes | 1051 → 51, 9690 bytes | 1051 → 51, 9690 bytes | 1051 → 51, 9690 bytes | 1051 → 51, 9690 bytes | 1051 → 51, 9690 bytes |
| next order to pack, young shop | 3 → 2, 173 bytes | 3 → 2, 173 bytes | 3 → 2, 173 bytes | 3 → 2, 173 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes | 40015 → 3, 189 bytes | 40015 → 3, 189 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes |
| all orders, young shop | 41 → 21, 2938 bytes | 41 → 21, 2938 bytes | 41 → 21, 2938 bytes | 41 → 21, 2938 bytes | 43 → 41, 2773 bytes | 43 → 41, 2773 bytes | 43 → 41, 2773 bytes | 43 → 41, 2773 bytes | 41 → 21, 2978 bytes | 41 → 21, 2978 bytes | 41 → 21, 2978 bytes | 41 → 21, 2978 bytes | 41 → 21, 2978 bytes | 41 → 21, 2978 bytes |
| order by tracking number, young shop | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes |
| category, links counted |  |  |  |  | 670 → 41, 2859 bytes | 670 → 41, 2859 bytes |  |  | 1359 → 21, 2819 bytes | 1359 → 21, 2819 bytes |  |  | 1359 → 21, 2819 bytes | 1359 → 21, 2819 bytes |
| checkout, fewer calls, 1 item |  |  |  |  | 8 → 5, 266 bytes | 8 → 5, 266 bytes |  |  | 8 → 3, 311 bytes | 8 → 3, 311 bytes |  |  | 8 → 3, 311 bytes | 8 → 3, 311 bytes |
| checkout, fewer calls, 2 items |  |  |  |  | 14 → 7, 316 bytes | 14 → 7, 317 bytes |  |  | 14 → 3, 403 bytes | 14 → 3, 403 bytes |  |  | 14 → 3, 403 bytes | 14 → 3, 403 bytes |
| checkout, fewer calls, 3 items |  |  |  |  | 20 → 9, 368 bytes | 20 → 9, 368 bytes |  |  | 20 → 3, 495 bytes | 20 → 3, 495 bytes |  |  | 20 → 3, 495 bytes | 20 → 3, 495 bytes |
| checkout, fewer calls, 4 items |  |  |  |  | 26 → 11, 420 bytes | 26 → 11, 420 bytes |  |  | 26 → 3, 588 bytes | 26 → 3, 588 bytes |  |  | 26 → 3, 588 bytes | 26 → 3, 588 bytes |
| checkout, fewer calls, 5 items |  |  |  |  | 32 → 13, 471 bytes | 32 → 13, 470 bytes |  |  | 32 → 3, 680 bytes | 32 → 3, 680 bytes |  |  | 32 → 3, 680 bytes | 32 → 3, 679 bytes |
| next order to pack, one statement |  |  |  |  | 3 → 2, 174 bytes | 3 → 2, 174 bytes |  |  | 3 → 2, 174 bytes | 3 → 2, 174 bytes |  |  | 3 → 2, 174 bytes | 3 → 2, 174 bytes |
| category, links counted, young shop |  |  |  |  | 854 → 41, 2776 bytes | 854 → 41, 2776 bytes |  |  | 998 → 21, 2776 bytes | 998 → 21, 2776 bytes |  |  | 998 → 21, 2776 bytes | 998 → 21, 2776 bytes |
| checkout, fewer calls, 1 item, young shop |  |  |  |  | 8 → 5, 262 bytes | 8 → 5, 261 bytes |  |  | 8 → 3, 308 bytes | 8 → 3, 308 bytes |  |  | 8 → 3, 308 bytes | 8 → 3, 308 bytes |
| checkout, fewer calls, 2 items, young shop |  |  |  |  | 14 → 7, 304 bytes | 14 → 7, 304 bytes |  |  | 14 → 3, 394 bytes | 14 → 3, 394 bytes |  |  | 14 → 3, 394 bytes | 14 → 3, 394 bytes |
| checkout, fewer calls, 3 items, young shop |  |  |  |  | 20 → 9, 351 bytes | 20 → 9, 351 bytes |  |  | 20 → 3, 483 bytes | 20 → 3, 484 bytes |  |  | 20 → 3, 484 bytes | 20 → 3, 484 bytes |
| checkout, fewer calls, 4 items, young shop |  |  |  |  | 26 → 11, 396 bytes | 26 → 11, 397 bytes |  |  | 26 → 3, 573 bytes | 26 → 3, 573 bytes |  |  | 26 → 3, 573 bytes | 26 → 3, 573 bytes |
| checkout, fewer calls, 5 items, young shop |  |  |  |  | 32 → 13, 453 bytes | 32 → 13, 453 bytes |  |  | 32 → 3, 667 bytes | 32 → 3, 667 bytes |  |  | 32 → 3, 667 bytes | 32 → 3, 667 bytes |
| next order to pack, one statement, young shop |  |  |  |  | 3 → 2, 172 bytes | 3 → 2, 172 bytes |  |  | 3 → 2, 172 bytes | 3 → 2, 172 bytes |  |  | 3 → 2, 172 bytes | 3 → 2, 172 bytes |

Records in the answer of the server, by model, and those that each tool loads for it, also if the database packed them into the row of another one. "The same" means as many as in the answer. The session of the login check is left out

|  | In the answer | pg 8.23.1 | pg 8.23.1, named statements | Prisma 7 7.10.1 | Prisma 7 7.10.1, relationJoins | Prisma 8 8.0.1 (latest) | Prisma 8 8.0.1 (latest), prepared queries | Prisma 8 8.1.0-dev.51 (dev) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| product page | 1 Product, 2 Picture, 5 Review | the same | the same | the same | the same | the same | the same | the same |
| category | 20 Picture, 20 Product | the same | the same | the same | the same | the same | the same | the same |
| category, links counted | 20 Picture, 20 Product |  |  | the same |  | the same |  | the same |
| add to cart, not yet in it | 2 CartItem, 2 Product | the same | the same | 3 CartItem, 3 Product | 3 CartItem, 3 Product | 2 CartItem, 3 Product | 2 CartItem, 3 Product | 2 CartItem, 3 Product |
| add to cart, already in it | 1 CartItem, 1 Product | the same | the same | 2 CartItem, 2 Product | 2 CartItem, 2 Product | 1 CartItem, 2 Product | 1 CartItem, 2 Product | 1 CartItem, 2 Product |
| my orders | 10 Order, 31 OrderItem, 31 Product | the same | the same | the same | the same | the same | the same | the same |
| checkout, 1 item | 1 Order | the same | the same | 1 Cart, 1 CartItem, 1 OrderItem, 2 Order, 2 Product | 1 Cart, 1 CartItem, 1 OrderItem, 2 Order, 2 Product | 1 Cart, 1 CartItem, 1 Order, 1 Product | 1 Cart, 1 CartItem, 1 Order, 1 Product | 1 Cart, 1 CartItem, 1 Order, 1 Product |
| checkout, 2 items | 1 Order | the same | the same | 1 Cart, 2 CartItem, 2 Order, 4 Product | 1 Cart, 2 CartItem, 2 Order, 4 Product | 1 Cart, 1 Order, 2 CartItem, 2 Product | 1 Cart, 1 Order, 2 CartItem, 2 Product | 1 Cart, 1 Order, 2 CartItem, 2 Product |
| checkout, 3 items | 1 Order | the same | the same | 1 Cart, 2 Order, 3 CartItem, 6 Product | 1 Cart, 2 Order, 3 CartItem, 6 Product | 1 Cart, 1 Order, 3 CartItem, 3 Product | 1 Cart, 1 Order, 3 CartItem, 3 Product | 1 Cart, 1 Order, 3 CartItem, 3 Product |
| checkout, 4 items | 1 Order | the same | the same | 1 Cart, 2 Order, 4 CartItem, 8 Product | 1 Cart, 2 Order, 4 CartItem, 8 Product | 1 Cart, 1 Order, 4 CartItem, 4 Product | 1 Cart, 1 Order, 4 CartItem, 4 Product | 1 Cart, 1 Order, 4 CartItem, 4 Product |
| checkout, 5 items | 1 Order | the same | the same | 1 Cart, 2 Order, 5 CartItem, 10 Product | 1 Cart, 2 Order, 5 CartItem, 10 Product | 1 Cart, 1 Order, 5 CartItem, 5 Product | 1 Cart, 1 Order, 5 CartItem, 5 Product | 1 Cart, 1 Order, 5 CartItem, 5 Product |
| checkout, fewer calls, 1 item | 1 Order |  |  | 1 Cart, 1 CartItem, 1 Order, 1 Product |  | 1 Cart, 1 CartItem, 1 Order, 1 Product |  | 1 Cart, 1 CartItem, 1 Order, 1 Product |
| checkout, fewer calls, 2 items | 1 Order |  |  | 1 Cart, 1 Order, 2 CartItem, 2 Product |  | 1 Cart, 1 Order, 2 CartItem, 2 Product |  | 1 Cart, 1 Order, 2 CartItem, 2 Product |
| checkout, fewer calls, 3 items | 1 Order |  |  | 1 Cart, 1 Order, 3 CartItem, 3 Product |  | 1 Cart, 1 Order, 3 CartItem, 3 Product |  | 1 Cart, 1 Order, 3 CartItem, 3 Product |
| checkout, fewer calls, 4 items | 1 Order |  |  | 1 Cart, 1 Order, 4 CartItem, 4 Product |  | 1 Cart, 1 Order, 4 CartItem, 4 Product |  | 1 Cart, 1 Order, 4 CartItem, 4 Product |
| checkout, fewer calls, 5 items | 1 Order |  |  | 1 Cart, 1 Order, 5 CartItem, 5 Product |  | 1 Cart, 1 Order, 5 CartItem, 5 Product |  | 1 Cart, 1 Order, 5 CartItem, 5 Product |
| customers with their latest orders | 50 Customer, 135 Order | the same | the same | 50 Customer, 2500 Order | the same | the same | the same | the same |
| customers with what they spent | 50 Customer | the same | the same | the same | the same | the same | the same | the same |
| next order to pack | 1 Order | the same | the same | 2 Order | 2 Order | 2 Order | 2 Order | 2 Order |
| next order to pack, one statement | 1 Order |  |  | the same |  | the same |  | the same |
| all orders | 20 Customer, 20 Order | the same | the same | the same | the same | the same | the same | the same |
| order by tracking number | 1 Order | the same | the same | the same | the same | the same | the same | the same |
| product page, young shop | 1 Product, 2 Picture, 5 Review | the same | the same | the same | the same | the same | the same | the same |
| category, young shop | 20 Picture, 20 Product | the same | the same | the same | the same | the same | the same | the same |
| category, links counted, young shop | 20 Picture, 20 Product |  |  | the same |  | the same |  | the same |
| add to cart, not yet in it, young shop | 2 CartItem, 2 Product | the same | the same | 3 CartItem, 3 Product | 3 CartItem, 3 Product | 2 CartItem, 3 Product | 2 CartItem, 3 Product | 2 CartItem, 3 Product |
| add to cart, already in it, young shop | 1 CartItem, 1 Product | the same | the same | 2 CartItem, 2 Product | 2 CartItem, 2 Product | 1 CartItem, 2 Product | 1 CartItem, 2 Product | 1 CartItem, 2 Product |
| my orders, young shop | 10 Order, 35 OrderItem, 35 Product | the same | the same | the same | the same | the same | the same | the same |
| checkout, 1 item, young shop | 1 Order | the same | the same | 1 Cart, 1 CartItem, 1 OrderItem, 2 Order, 2 Product | 1 Cart, 1 CartItem, 1 OrderItem, 2 Order, 2 Product | 1 Cart, 1 CartItem, 1 Order, 1 Product | 1 Cart, 1 CartItem, 1 Order, 1 Product | 1 Cart, 1 CartItem, 1 Order, 1 Product |
| checkout, 2 items, young shop | 1 Order | the same | the same | 1 Cart, 2 CartItem, 2 Order, 4 Product | 1 Cart, 2 CartItem, 2 Order, 4 Product | 1 Cart, 1 Order, 2 CartItem, 2 Product | 1 Cart, 1 Order, 2 CartItem, 2 Product | 1 Cart, 1 Order, 2 CartItem, 2 Product |
| checkout, 3 items, young shop | 1 Order | the same | the same | 1 Cart, 2 Order, 3 CartItem, 6 Product | 1 Cart, 2 Order, 3 CartItem, 6 Product | 1 Cart, 1 Order, 3 CartItem, 3 Product | 1 Cart, 1 Order, 3 CartItem, 3 Product | 1 Cart, 1 Order, 3 CartItem, 3 Product |
| checkout, 4 items, young shop | 1 Order | the same | the same | 1 Cart, 2 Order, 4 CartItem, 8 Product | 1 Cart, 2 Order, 4 CartItem, 8 Product | 1 Cart, 1 Order, 4 CartItem, 4 Product | 1 Cart, 1 Order, 4 CartItem, 4 Product | 1 Cart, 1 Order, 4 CartItem, 4 Product |
| checkout, 5 items, young shop | 1 Order | the same | the same | 1 Cart, 2 Order, 5 CartItem, 10 Product | 1 Cart, 2 Order, 5 CartItem, 10 Product | 1 Cart, 1 Order, 5 CartItem, 5 Product | 1 Cart, 1 Order, 5 CartItem, 5 Product | 1 Cart, 1 Order, 5 CartItem, 5 Product |
| checkout, fewer calls, 1 item, young shop | 1 Order |  |  | 1 Cart, 1 CartItem, 1 Order, 1 Product |  | 1 Cart, 1 CartItem, 1 Order, 1 Product |  | 1 Cart, 1 CartItem, 1 Order, 1 Product |
| checkout, fewer calls, 2 items, young shop | 1 Order |  |  | 1 Cart, 1 Order, 2 CartItem, 2 Product |  | 1 Cart, 1 Order, 2 CartItem, 2 Product |  | 1 Cart, 1 Order, 2 CartItem, 2 Product |
| checkout, fewer calls, 3 items, young shop | 1 Order |  |  | 1 Cart, 1 Order, 3 CartItem, 3 Product |  | 1 Cart, 1 Order, 3 CartItem, 3 Product |  | 1 Cart, 1 Order, 3 CartItem, 3 Product |
| checkout, fewer calls, 4 items, young shop | 1 Order |  |  | 1 Cart, 1 Order, 4 CartItem, 4 Product |  | 1 Cart, 1 Order, 4 CartItem, 4 Product |  | 1 Cart, 1 Order, 4 CartItem, 4 Product |
| checkout, fewer calls, 5 items, young shop | 1 Order |  |  | 1 Cart, 1 Order, 5 CartItem, 5 Product |  | 1 Cart, 1 Order, 5 CartItem, 5 Product |  | 1 Cart, 1 Order, 5 CartItem, 5 Product |
| customers with their latest orders, young shop | 50 Customer, 120 Order | the same | the same | 50 Customer, 500 Order | the same | the same | the same | the same |
| customers with what they spent, young shop | 50 Customer | the same | the same | the same | the same | the same | the same | the same |
| next order to pack, young shop | 1 Order | the same | the same | 2 Order | 2 Order | 2 Order | 2 Order | 2 Order |
| next order to pack, one statement, young shop | 1 Order |  |  | the same |  | the same |  | the same |
| all orders, young shop | 20 Customer, 20 Order | the same | the same | the same | the same | the same | the same | the same |
| order by tracking number, young shop | 1 Order | the same | the same | the same | the same | the same | the same | the same |
| checkout, same steps as Prisma, 1 item | 1 Order | 1 CartItem, 1 Order, 1 Product |  |  |  |  |  |  |
| checkout, same steps as Prisma, 2 items | 1 Order | 1 Order, 2 CartItem, 2 Product |  |  |  |  |  |  |
| checkout, same steps as Prisma, 3 items | 1 Order | 1 Order, 3 CartItem, 3 Product |  |  |  |  |  |  |
| checkout, same steps as Prisma, 4 items | 1 Order | 1 Order, 4 CartItem, 4 Product |  |  |  |  |  |  |
| checkout, same steps as Prisma, 5 items | 1 Order | 1 Order, 5 CartItem, 5 Product |  |  |  |  |  |  |
| checkout, same steps as Prisma, 1 item, young shop | 1 Order | 1 CartItem, 1 Order, 1 Product |  |  |  |  |  |  |
| checkout, same steps as Prisma, 2 items, young shop | 1 Order | 1 Order, 2 CartItem, 2 Product |  |  |  |  |  |  |
| checkout, same steps as Prisma, 3 items, young shop | 1 Order | 1 Order, 3 CartItem, 3 Product |  |  |  |  |  |  |
| checkout, same steps as Prisma, 4 items, young shop | 1 Order | 1 Order, 4 CartItem, 4 Product |  |  |  |  |  |  |
| checkout, same steps as Prisma, 5 items, young shop | 1 Order | 1 Order, 5 CartItem, 5 Product |  |  |  |  |  |  |

Where the time of a request alone goes, 10 per second, in ms: mean response time = distance (the longest chain, times the measured round trip, of which we add 1 ms) + database + CPU time of the app + the rest, which these parts do not explain

|  | pg 8.23.1, Bun | pg 8.23.1, Node | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| product page | 2.29 = 1.11 + 0.36 + 0.46 + 0.37 | 2.42 = 1.10 + 0.37 + 0.44 + 0.50 | 4.05 = 2.22 + 0.44 + 1.10 + 0.30 | 4.17 = 2.27 + 0.43 + 1.21 + 0.26 | 3.14 = 1.11 + 0.38 + 1.41 + 0.23 | 4.09 = 1.11 + 0.44 + 2.44 + 0.10 | 2.91 = 1.12 + 0.37 + 1.20 + 0.21 | 3.21 = 1.12 + 0.41 + 1.08 + 0.61 |
| category | 2.47 = 1.12 + 0.54 + 0.41 + 0.39 | 2.57 = 1.12 + 0.55 + 0.39 + 0.52 | 4.10 = 2.28 + 1.12 + 1.11 - 0.40 | 4.24 = 2.20 + 0.98 + 1.90 - 0.84 | 3.51 = 1.13 + 1.49 + 1.71 - 0.82 | 3.97 = 1.15 + 1.42 + 1.88 - 0.48 | 3.31 = 1.10 + 1.42 + 1.51 - 0.73 | 3.49 = 1.12 + 1.49 + 1.22 - 0.33 |
| add to cart | 4.67 = 3.34 + 0.45 + 0.50 + 0.38 | 4.72 = 3.38 + 0.45 + 0.52 + 0.37 | 7.92 = 5.53 + 0.46 + 1.52 + 0.41 | 8.17 = 5.57 + 0.38 + 2.36 - 0.14 | 7.44 = 4.63 + 0.45 + 2.42 - 0.06 | 7.98 = 4.56 + 0.40 + 3.21 - 0.18 | 6.65 = 4.53 + 0.39 + 1.58 + 0.15 | 7.30 = 4.60 + 0.44 + 1.77 + 0.49 |
| my orders | 3.94 = 2.23 + 0.80 + 0.54 + 0.37 | 4.07 = 2.21 + 0.82 + 0.54 + 0.50 | 7.10 = 4.49 + 0.77 + 1.62 + 0.23 | 7.46 = 4.47 + 0.72 + 1.95 + 0.32 | 5.11 = 2.24 + 0.78 + 2.18 - 0.09 | 5.92 = 2.24 + 0.86 + 2.59 + 0.23 | 4.67 = 2.21 + 0.77 + 1.56 + 0.13 | 5.50 = 2.24 + 0.85 + 2.04 + 0.36 |
| checkout | 3.68 = 2.23 + 0.54 + 0.42 + 0.49 | 3.80 = 2.23 + 0.57 + 0.44 + 0.56 | 19 = 15 + 0.85 + 3.04 - 0.04 | 18 = 14 + 0.66 + 3.16 + 0.02 | 18 = 13 + 0.78 + 4.36 - 0.02 | 19 = 13 + 0.73 + 4.93 + 0.23 | 17 = 13 + 0.69 + 3.07 - 0.21 | 18 = 14 + 0.73 + 3.91 - 0.04 |
| customers with their latest orders | 6.36 = 2.22 + 3.16 + 1.02 - 0.04 | 6.85 = 2.22 + 3.41 + 0.99 + 0.23 | 13 = 3.36 + 4.29 + 5.87 - 0.96 | 11 = 3.28 + 3.77 + 4.85 - 0.61 | 9.01 = 2.21 + 3.51 + 3.72 - 0.43 | 10 = 2.22 + 3.52 + 4.09 + 0.17 | 7.69 = 2.21 + 3.44 + 2.11 - 0.07 | 8.01 = 2.20 + 3.52 + 1.88 + 0.41 |
| customers with what they spent | 6.14 = 2.22 + 2.97 + 0.66 + 0.28 | 6.21 = 2.21 + 2.97 + 0.64 + 0.39 | 8.33 = 3.43 + 3.15 + 1.51 + 0.24 | 8.39 = 3.34 + 3.04 + 1.53 + 0.48 | 8.02 = 2.22 + 3.24 + 2.79 - 0.23 | 8.44 = 2.21 + 3.14 + 3.04 + 0.04 | 7.25 = 2.23 + 3.12 + 1.87 + 0.03 | 7.61 = 2.22 + 3.18 + 2.18 + 0.03 |
| next order to pack | 3.19 = 2.22 + 0.25 + 0.42 + 0.31 | 3.45 = 2.23 + 0.27 + 0.47 + 0.47 | 7.28 = 5.56 + 0.29 + 1.30 + 0.13 | 7.49 = 5.53 + 0.25 + 1.63 + 0.07 | 8.00 = 5.55 + 0.30 + 2.05 + 0.10 | 9.55 = 5.63 + 0.29 + 3.75 - 0.12 | 7.45 = 5.56 + 0.28 + 1.60 + 0.01 | 7.75 = 5.54 + 0.27 + 1.58 + 0.37 |
| all orders | 3.29 = 2.24 + 0.28 + 0.56 + 0.20 | 3.43 = 2.24 + 0.29 + 0.59 + 0.30 | 5.18 = 3.41 + 0.32 + 1.33 + 0.12 | 5.69 = 3.34 + 0.35 + 1.48 + 0.52 | 4.65 = 2.28 + 0.34 + 1.96 + 0.06 | 4.77 = 2.21 + 0.33 + 2.09 + 0.14 | 4.17 = 2.26 + 0.31 + 1.73 - 0.13 | 4.82 = 2.23 + 0.34 + 2.08 + 0.17 |
| order by tracking number | 3.14 = 2.27 + 0.17 + 0.43 + 0.27 | 3.20 = 2.21 + 0.16 + 0.45 + 0.37 | 4.10 = 2.25 + 0.23 + 1.12 + 0.50 | 3.81 = 2.23 + 0.16 + 1.45 - 0.02 | 3.79 = 2.23 + 0.18 + 1.16 + 0.22 | 4.26 = 2.25 + 0.16 + 1.87 - 0.03 | 3.48 = 2.20 + 0.15 + 0.98 + 0.15 | 4.20 = 2.34 + 0.18 + 1.50 + 0.18 |
| product page, young shop | 2.21 = 1.11 + 0.23 + 0.45 + 0.41 | 2.21 = 1.12 + 0.23 + 0.43 + 0.44 | 4.21 = 2.29 + 0.30 + 1.22 + 0.39 | 3.94 = 2.28 + 0.26 + 1.07 + 0.32 | 3.24 = 1.14 + 0.30 + 1.47 + 0.33 | 3.47 = 1.15 + 0.27 + 1.66 + 0.39 | 2.77 = 1.11 + 0.24 + 1.11 + 0.31 | 3.23 = 1.13 + 0.27 + 1.24 + 0.60 |
| category, young shop | 2.39 = 1.11 + 0.41 + 0.40 + 0.46 | 2.56 = 1.12 + 0.44 + 0.45 + 0.55 | 4.21 = 2.27 + 0.87 + 1.14 - 0.06 | 4.40 = 2.28 + 0.81 + 1.52 - 0.20 | 3.54 = 1.14 + 0.95 + 1.69 - 0.24 | 4.23 = 1.14 + 0.97 + 2.47 - 0.35 | 3.18 = 1.12 + 0.96 + 1.30 - 0.19 | 3.74 = 1.11 + 0.99 + 1.68 - 0.04 |
| add to cart, young shop | 4.50 = 3.36 + 0.37 + 0.49 + 0.29 | 4.63 = 3.36 + 0.37 + 0.50 + 0.39 | 7.75 = 5.60 + 0.38 + 1.56 + 0.22 | 7.82 = 5.59 + 0.35 + 1.67 + 0.21 | 7.15 = 4.53 + 0.40 + 2.04 + 0.18 | 8.23 = 4.70 + 0.37 + 3.30 - 0.14 | 6.72 = 4.57 + 0.35 + 1.83 - 0.03 | 7.13 = 4.52 + 0.38 + 1.80 + 0.44 |
| my orders, young shop | 3.60 = 2.24 + 0.47 + 0.52 + 0.38 | 3.80 = 2.23 + 0.48 + 0.56 + 0.53 | 6.53 = 4.55 + 0.46 + 1.36 + 0.16 | 6.83 = 4.43 + 0.43 + 2.03 - 0.07 | 5.12 = 2.21 + 0.53 + 2.17 + 0.21 | 5.27 = 2.22 + 0.48 + 2.46 + 0.09 | 4.40 = 2.24 + 0.47 + 1.65 + 0.03 | 4.59 = 2.20 + 0.50 + 1.47 + 0.42 |
| checkout, young shop | 3.60 = 2.24 + 0.50 + 0.45 + 0.41 | 3.92 = 2.23 + 0.56 + 0.53 + 0.60 | 18 = 15 + 0.69 + 2.63 - 0.34 | 18 = 14 + 0.62 + 3.42 + 0.06 | 18 = 13 + 0.72 + 4.30 + 0.07 | 20 = 13 + 0.70 + 5.59 - 0.03 | 17 = 13 + 0.63 + 2.97 - 0.27 | 17 = 14 + 0.65 + 2.99 + 0.08 |
| customers with their latest orders, young shop | 4.53 = 2.23 + 1.06 + 1.14 + 0.09 | 4.47 = 2.22 + 1.01 + 0.96 + 0.28 | 6.85 = 3.37 + 0.91 + 2.62 - 0.05 | 6.51 = 3.35 + 0.78 + 2.34 + 0.04 | 6.51 = 2.22 + 1.22 + 3.44 - 0.37 | 7.43 = 2.26 + 1.13 + 4.39 - 0.35 | 5.28 = 2.23 + 1.10 + 2.13 - 0.18 | 5.40 = 2.22 + 1.15 + 1.72 + 0.32 |
| customers with what they spent, young shop | 4.01 = 2.24 + 0.83 + 0.67 + 0.27 | 4.07 = 2.24 + 0.83 + 0.64 + 0.36 | 6.33 = 3.37 + 0.80 + 1.77 + 0.39 | 6.50 = 3.33 + 0.76 + 2.16 + 0.24 | 5.89 = 2.22 + 1.03 + 2.87 - 0.23 | 6.67 = 2.27 + 1.03 + 3.56 - 0.18 | 4.90 = 2.22 + 0.94 + 1.68 + 0.06 | 5.31 = 2.21 + 0.99 + 1.72 + 0.39 |
| next order to pack, young shop | 3.27 = 2.27 + 0.25 + 0.43 + 0.32 | 3.28 = 2.20 + 0.23 + 0.43 + 0.42 | 7.74 = 5.66 + 0.30 + 1.55 + 0.23 | 7.94 = 5.53 + 0.25 + 1.81 + 0.36 | 7.84 = 5.54 + 0.27 + 1.93 + 0.10 | 8.74 = 5.52 + 0.28 + 2.70 + 0.24 | 7.32 = 5.64 + 0.24 + 1.48 - 0.04 | 8.45 = 5.55 + 0.28 + 2.40 + 0.22 |
| all orders, young shop | 3.25 = 2.25 + 0.26 + 0.52 + 0.21 | 3.45 = 2.23 + 0.28 + 0.55 + 0.38 | 5.26 = 3.37 + 0.33 + 1.23 + 0.33 | 5.57 = 3.35 + 0.29 + 1.61 + 0.31 | 4.56 = 2.21 + 0.33 + 1.86 + 0.17 | 5.01 = 2.26 + 0.32 + 2.38 + 0.04 | 3.99 = 2.21 + 0.29 + 1.32 + 0.16 | 4.60 = 2.23 + 0.34 + 1.76 + 0.28 |
| order by tracking number, young shop | 3.08 = 2.22 + 0.15 + 0.42 + 0.29 | 3.24 = 2.28 + 0.16 + 0.48 + 0.32 | 3.62 = 2.23 + 0.16 + 0.93 + 0.30 | 3.64 = 2.21 + 0.15 + 0.89 + 0.39 | 3.78 = 2.22 + 0.16 + 1.24 + 0.16 | 4.27 = 2.24 + 0.16 + 1.97 - 0.10 | 3.54 = 2.21 + 0.15 + 0.98 + 0.19 | 3.84 = 2.21 + 0.19 + 0.99 + 0.45 |

Where the time of a request alone goes with the faster options and in the other ways of a single request, in ms and in the same parts

|  | pg 8.23.1, Bun | pg 8.23.1, named statements, Bun | pg 8.23.1, named statements, Node | pg 8.23.1, Node | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 7 7.10.1, relationJoins, Bun | Prisma 7 7.10.1, relationJoins, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.0.1 (latest), prepared queries, Bun | Prisma 8 8.0.1 (latest), prepared queries, Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| checkout, same steps as Prisma | 13 = 11 + 0.73 + 0.70 + 0.08 |  |  | 13 = 11 + 0.78 + 0.86 + 0.38 |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, young shop | 13 = 11 + 0.68 + 0.74 - 0.06 |  |  | 13 = 11 + 0.72 + 0.90 + 0.28 |  |  |  |  |  |  |  |  |  |  |
| product page |  | 2.17 = 1.11 + 0.26 + 0.46 + 0.33 | 2.23 = 1.11 + 0.26 + 0.45 + 0.40 |  |  |  | 3.04 = 1.11 + 0.57 + 0.84 + 0.51 | 3.45 = 1.10 + 0.63 + 0.95 + 0.77 |  |  | 2.62 = 1.10 + 0.27 + 1.01 + 0.23 | 2.66 = 1.12 + 0.26 + 1.11 + 0.18 |  |  |
| category |  | 2.43 = 1.11 + 0.57 + 0.46 + 0.28 | 2.53 = 1.12 + 0.58 + 0.42 + 0.41 |  |  |  | 2.83 = 1.11 + 1.17 + 0.81 - 0.26 | 3.13 = 1.11 + 1.23 + 0.99 - 0.20 |  |  | 3.41 = 1.10 + 1.61 + 1.29 - 0.58 | 3.70 = 1.12 + 1.58 + 1.48 - 0.48 |  |  |
| add to cart |  | 4.49 = 3.36 + 0.26 + 0.57 + 0.30 | 4.33 = 3.30 + 0.25 + 0.50 + 0.28 |  |  |  | 6.31 = 4.55 + 0.44 + 1.12 + 0.20 | 7.29 = 4.46 + 0.46 + 1.97 + 0.39 |  |  | 6.44 = 4.59 + 0.28 + 1.54 + 0.03 | 6.90 = 4.57 + 0.27 + 1.78 + 0.28 |  |  |
| my orders |  | 3.58 = 2.26 + 0.59 + 0.53 + 0.20 | 3.89 = 2.25 + 0.65 + 0.59 + 0.40 |  |  |  | 5.44 = 2.25 + 1.79 + 1.20 + 0.20 | 6.34 = 2.25 + 1.90 + 1.55 + 0.64 |  |  | 4.47 = 2.26 + 0.63 + 1.64 - 0.07 | 4.73 = 2.28 + 0.68 + 1.37 + 0.40 |  |  |
| checkout |  | 3.47 = 2.26 + 0.36 + 0.50 + 0.35 | 3.64 = 2.26 + 0.36 + 0.55 + 0.46 |  |  |  | 15 = 12 + 0.78 + 2.18 + 0.08 | 17 = 12 + 0.83 + 3.11 + 0.40 |  |  | 18 = 13 + 0.63 + 3.83 - 0.35 | 18 = 13 + 0.58 + 3.49 + 0.36 |  |  |
| customers with their latest orders |  | 6.33 = 2.22 + 3.22 + 1.00 - 0.11 | 6.91 = 2.25 + 3.47 + 1.14 + 0.05 |  |  |  | 12 = 2.22 + 7.97 + 1.45 + 0.01 | 14 = 2.21 + 9.28 + 3.01 - 0.27 |  |  | 8.15 = 2.26 + 3.41 + 3.00 - 0.51 | 8.58 = 2.24 + 3.29 + 3.16 - 0.11 |  |  |
| customers with what they spent |  | 6.01 = 2.23 + 2.90 + 0.68 + 0.20 | 6.00 = 2.23 + 2.84 + 0.66 + 0.27 |  |  |  |  |  |  |  | 7.20 = 2.25 + 3.12 + 2.10 - 0.27 | 7.82 = 2.25 + 3.22 + 2.41 - 0.06 |  |  |
| next order to pack |  | 3.34 = 2.25 + 0.19 + 0.46 + 0.43 | 3.16 = 2.21 + 0.15 + 0.45 + 0.35 |  |  |  |  |  |  |  | 43 = 5.54 + 35 + 2.02 + 0.24 | 41 = 5.49 + 33 + 2.25 + 0.39 |  |  |
| all orders |  | 3.22 = 2.31 + 0.17 + 0.57 + 0.16 | 3.30 = 2.24 + 0.17 + 0.57 + 0.32 |  |  |  |  |  |  |  | 3.82 = 2.19 + 0.18 + 1.57 - 0.12 | 4.11 = 2.22 + 0.19 + 1.61 + 0.09 |  |  |
| order by tracking number |  | 3.01 = 2.24 + 0.08 + 0.45 + 0.23 | 3.12 = 2.21 + 0.08 + 0.49 + 0.33 |  |  |  |  |  |  |  | 3.50 = 2.21 + 0.08 + 1.00 + 0.20 | 3.84 = 2.28 + 0.09 + 1.13 + 0.34 |  |  |
| product page, young shop |  | 2.07 = 1.13 + 0.13 + 0.50 + 0.32 | 2.07 = 1.13 + 0.12 + 0.45 + 0.36 |  |  |  | 2.76 = 1.12 + 0.38 + 1.05 + 0.21 | 3.34 = 1.15 + 0.38 + 1.15 + 0.66 |  |  | 2.49 = 1.15 + 0.13 + 0.94 + 0.26 | 2.44 = 1.12 + 0.12 + 0.86 + 0.34 |  |  |
| category, young shop |  | 2.18 = 1.13 + 0.26 + 0.48 + 0.32 | 2.42 = 1.12 + 0.27 + 0.55 + 0.48 |  |  |  | 2.98 = 1.13 + 0.96 + 0.97 - 0.07 | 3.53 = 1.12 + 1.00 + 1.75 - 0.33 |  |  | 2.63 = 1.11 + 0.55 + 1.10 - 0.13 | 2.83 = 1.12 + 0.55 + 1.26 - 0.10 |  |  |
| add to cart, young shop |  | 4.23 = 3.37 + 0.19 + 0.50 + 0.16 | 4.35 = 3.37 + 0.20 + 0.54 + 0.24 |  |  |  | 6.34 = 4.51 + 0.38 + 1.21 + 0.24 | 6.94 = 4.40 + 0.39 + 1.77 + 0.39 |  |  | 6.97 = 4.63 + 0.27 + 2.00 + 0.08 | 7.49 = 4.52 + 0.23 + 3.04 - 0.30 |  |  |
| my orders, young shop |  | 3.44 = 2.28 + 0.26 + 0.61 + 0.28 | 3.48 = 2.22 + 0.27 + 0.57 + 0.41 |  |  |  | 4.15 = 2.21 + 0.63 + 1.01 + 0.30 | 5.28 = 2.25 + 0.75 + 1.85 + 0.44 |  |  | 3.91 = 2.21 + 0.30 + 1.23 + 0.16 | 4.08 = 2.20 + 0.28 + 1.46 + 0.14 |  |  |
| checkout, young shop |  | 3.28 = 2.27 + 0.29 + 0.43 + 0.28 | 3.66 = 2.24 + 0.35 + 0.56 + 0.51 |  |  |  | 15 = 12 + 0.72 + 2.63 - 0.10 | 17 = 12 + 0.77 + 3.46 + 0.45 |  |  | 17 = 13 + 0.51 + 3.34 - 0.56 | 18 = 13 + 0.53 + 4.17 + 0.32 |  |  |
| customers with their latest orders, young shop |  | 4.03 = 2.25 + 0.86 + 1.01 - 0.08 | 4.09 = 2.20 + 0.84 + 0.97 + 0.08 |  |  |  | 6.10 = 2.23 + 2.22 + 1.62 + 0.04 | 7.00 = 2.22 + 2.36 + 2.10 + 0.31 |  |  | 5.84 = 2.22 + 1.07 + 3.18 - 0.62 | 6.11 = 2.21 + 1.05 + 3.15 - 0.30 |  |  |
| customers with what they spent, young shop |  | 3.75 = 2.24 + 0.68 + 0.64 + 0.18 | 3.93 = 2.21 + 0.71 + 0.67 + 0.34 |  |  |  |  |  |  |  | 4.86 = 2.23 + 0.83 + 2.27 - 0.46 | 5.46 = 2.21 + 0.87 + 2.57 - 0.19 |  |  |
| next order to pack, young shop |  | 3.23 = 2.30 + 0.14 + 0.50 + 0.28 | 3.14 = 2.21 + 0.13 + 0.45 + 0.34 |  |  |  |  |  |  |  | 11 = 5.55 + 3.84 + 1.92 + 0.17 | 12 = 5.69 + 3.75 + 3.17 - 0.42 |  |  |
| all orders, young shop |  | 3.26 = 2.25 + 0.18 + 0.58 + 0.24 | 3.33 = 2.23 + 0.16 + 0.60 + 0.32 |  |  |  |  |  |  |  | 3.91 = 2.24 + 0.17 + 1.49 + 0.02 | 4.07 = 2.22 + 0.17 + 1.50 + 0.19 |  |  |
| order by tracking number, young shop |  | 2.97 = 2.23 + 0.07 + 0.48 + 0.19 | 3.05 = 2.24 + 0.07 + 0.47 + 0.28 |  |  |  |  |  |  |  | 3.22 = 2.20 + 0.06 + 0.89 + 0.07 | 3.51 = 2.28 + 0.08 + 0.88 + 0.27 |  |  |
| category, links counted |  |  |  |  | 4.57 = 2.32 + 0.63 + 1.41 + 0.21 | 4.35 = 2.22 + 0.52 + 1.97 - 0.35 |  |  | 3.58 = 1.12 + 0.89 + 1.97 - 0.39 | 3.68 = 1.13 + 0.81 + 1.89 - 0.15 |  |  | 3.26 = 1.12 + 0.80 + 1.44 - 0.11 | 3.64 = 1.13 + 0.85 + 1.45 + 0.21 |
| checkout, fewer calls |  |  |  |  | 15 = 11 + 0.79 + 2.56 + 0.27 | 15 = 11 + 0.71 + 3.40 + 0.29 |  |  | 13 = 8.84 + 0.79 + 2.87 + 0.33 | 14 = 8.91 + 0.79 + 3.99 + 0.35 |  |  | 12 = 8.87 + 0.72 + 2.33 + 0.16 | 13 = 8.83 + 0.83 + 2.26 + 0.82 |
| next order to pack, one statement |  |  |  |  | 3.89 = 2.30 + 0.29 + 0.92 + 0.39 | 4.11 = 2.23 + 0.31 + 1.16 + 0.41 |  |  | 4.35 = 2.24 + 0.29 + 1.54 + 0.28 | 4.50 = 2.23 + 0.26 + 1.59 + 0.42 |  |  | 3.82 = 2.23 + 0.25 + 1.12 + 0.22 | 4.52 = 2.24 + 0.28 + 1.44 + 0.57 |
| category, links counted, young shop |  |  |  |  | 4.17 = 2.25 + 0.60 + 1.22 + 0.10 | 4.13 = 2.22 + 0.53 + 1.20 + 0.19 |  |  | 3.19 = 1.11 + 0.63 + 1.71 - 0.26 | 3.60 = 1.11 + 0.65 + 1.81 + 0.03 |  |  | 3.04 = 1.11 + 0.62 + 1.40 - 0.09 | 3.60 = 1.12 + 0.73 + 1.52 + 0.23 |
| checkout, fewer calls, young shop |  |  |  |  | 16 = 11 + 0.87 + 3.05 + 0.42 | 15 = 11 + 0.66 + 2.85 + 0.33 |  |  | 13 = 8.96 + 0.76 + 3.25 - 0.05 | 14 = 8.90 + 0.73 + 3.52 + 0.43 |  |  | 12 = 8.83 + 0.70 + 2.66 - 0.05 | 13 = 8.95 + 0.75 + 3.30 + 0.36 |
| next order to pack, one statement, young shop |  |  |  |  | 4.37 = 2.30 + 0.32 + 1.20 + 0.55 | 4.20 = 2.23 + 0.27 + 1.30 + 0.39 |  |  | 4.22 = 2.23 + 0.25 + 1.53 + 0.21 | 4.73 = 2.22 + 0.24 + 2.62 - 0.36 |  |  | 3.76 = 2.23 + 0.23 + 1.10 + 0.20 | 4.04 = 2.23 + 0.26 + 1.12 + 0.44 |

Slow queries, each way alone: median response time, CPU time of the server and time in the database, in ms

|  | pg 8.23.1, Bun | pg 8.23.1, Node | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 7 7.10.1, relationJoins, Bun | Prisma 7 7.10.1, relationJoins, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| add new products, 10 products, 10 per second, 1 ms to the database | 3.44, 0.58, 0.28 | 3.48, 0.53, 0.26 | 4.83, 2.45, 0.27 | 5.39, 3.64, 0.29 |  |  | 4.37, 2.05, 0.26 | 4.74, 2.80, 0.28 | 4.12, 1.82, 0.27 | 4.08, 1.39, 0.28 |
| add new products, creates in a loop, 10 products, 10 per second, 1 ms to the database | 14, 0.91, 0.40 | 14, 1.15, 0.43 | 16, 2.98, 0.54 | 16, 3.09, 0.49 |  |  | 17, 4.56, 0.46 | 17, 4.64, 0.48 | 16, 4.54, 0.46 | 16, 3.13, 0.52 |
| add new products, 100 products, 5 per second, 1 ms to the database | 4.51, 1.15, 0.91 | 4.42, 0.76, 0.85 | 13, 11, 0.98 | 14, 11, 1.04 |  |  | 7.26, 4.42, 0.87 | 7.19, 3.60, 0.90 | 6.71, 3.67, 0.91 | 6.38, 3.22, 0.87 |
| add new products, creates in a loop, 100 products, 5 per second, 1 ms to the database | 119, 5.59, 2.94 | 120, 5.83, 2.83 | 134, 19, 3.44 | 137, 21, 3.41 |  |  | 145, 33, 3.24 | 150, 36, 3.45 | 137, 22, 3.21 | 138, 22, 3.64 |
| add new products, 100 products, 5 per second, 5 ms to the database | 13, 1.17, 1.01 | 13, 0.80, 0.80 | 21, 12, 1.05 | 21, 11, 1.04 |  |  | 15, 4.23, 0.88 | 17, 9.14, 0.91 | 15, 4.42, 0.94 | 14, 3.23, 0.95 |
| add new products, creates in a loop, 100 products, 5 per second, 5 ms to the database | 524, 5.02, 3.51 | 524, 5.16, 3.15 | 540, 18, 3.90 | 545, 21, 3.62 |  |  | 556, 33, 3.60 | 567, 37, 4.04 | 551, 24, 3.90 | 545, 19, 3.59 |
| all orders, 10 orders, 10 per second, 1 ms to the database | 3.44, 0.59, 0.27 | 3.41, 0.92, 0.25 | 5.08, 1.27, 0.32 | 5.23, 1.11, 0.30 |  |  | 4.55, 1.80, 0.31 | 4.60, 1.71, 0.33 | 4.24, 1.51, 0.29 | 4.12, 1.15, 0.29 |
| all orders, concurrent lookups, 10 orders, 10 per second, 1 ms to the database | 5.03, 0.89, 0.59 | 5.28, 0.86, 0.58 | 5.18, 1.44, 0.28 | 5.50, 2.42, 0.30 |  |  | 6.26, 2.48, 0.66 | 6.26, 2.31, 0.61 | 6.13, 2.16, 0.66 | 5.89, 1.64, 0.60 |
| all orders, 50 orders, 10 per second, 1 ms to the database | 3.66, 0.72, 0.40 | 3.77, 0.68, 0.42 | 5.55, 1.70, 0.45 | 5.55, 1.48, 0.40 |  |  | 5.23, 2.44, 0.55 | 5.18, 2.17, 0.45 | 4.55, 1.68, 0.46 | 4.69, 1.48, 0.51 |
| all orders, concurrent lookups, 50 orders, 10 per second, 1 ms to the database | 9.89, 2.20, 1.75 | 9.99, 2.35, 1.69 | 6.19, 2.66, 0.42 | 6.07, 2.21, 0.39 |  |  | 13, 6.61, 1.78 | 13, 6.68, 1.89 | 12, 5.72, 2.00 | 12, 5.22, 1.90 |
| all orders, 50 orders, 10 per second, 5 ms to the database | 12, 0.75, 0.44 | 12, 0.73, 0.42 | 18, 1.53, 0.43 | 18, 2.73, 0.45 |  |  | 13, 2.49, 0.47 | 13, 2.27, 0.45 | 13, 1.84, 0.46 | 13, 1.52, 0.47 |
| all orders, concurrent lookups, 50 orders, 10 per second, 5 ms to the database | 38, 2.09, 1.81 | 38, 2.41, 1.76 | 18, 2.45, 0.48 | 19, 2.50, 0.44 |  |  | 42, 8.97, 2.06 | 41, 7.64, 1.79 | 40, 5.65, 1.79 | 40, 5.04, 1.85 |
| all orders, page 1,000, 10 per second, 1 ms to the database | 3.48, 0.62, 0.29 | 3.55, 0.63, 0.29 | 5.23, 1.92, 0.31 | 5.39, 1.20, 0.32 |  |  | 4.55, 1.88, 0.35 | 4.74, 1.77, 0.33 | 4.24, 1.72, 0.35 | 4.24, 1.29, 0.34 |
| all orders, offset, page 1,000, 10 per second, 1 ms to the database | 4.78, 0.65, 1.52 | 4.83, 0.60, 1.52 | 6.32, 1.37, 1.52 | 6.45, 1.23, 1.46 |  |  | 44, 2.08, 40 | 44, 1.86, 39 | 42, 1.71, 37 | 43, 5.50, 38 |
| all orders, page 2, 10 per second, 1 ms to the database | 3.44, 0.58, 0.31 | 3.62, 0.63, 0.30 | 5.23, 1.39, 0.34 | 5.28, 1.23, 0.33 |  |  | 4.60, 2.00, 0.37 | 4.74, 1.79, 0.34 | 4.24, 1.51, 0.33 | 4.37, 1.27, 0.35 |
| all orders, offset, page 2, 10 per second, 1 ms to the database | 3.62, 0.63, 0.33 | 3.58, 0.59, 0.33 | 5.13, 1.82, 0.35 | 5.28, 1.20, 0.29 |  |  | 4.64, 1.84, 0.41 | 4.69, 1.69, 0.39 | 4.33, 1.61, 0.38 | 4.24, 2.75, 0.39 |
| category, 2,000 products, 10 per second, 1 ms to the database | 2.88, 0.49, 0.79 | 2.82, 0.45, 0.75 | 5.55, 1.29, 3.41 | 5.78, 1.20, 3.09 |  |  | 5.89, 2.80, 3.82 | 5.08, 1.47, 3.53 | 5.34, 2.72, 3.37 | 5.03, 1.29, 3.68 |
| category, no limit, 2,000 products, 10 per second, 1 ms to the database | 11, 3.88, 6.80 | 12, 4.19, 6.72 | 16, 11, 5.38 | 15, 12, 5.64 |  |  | 24, 19, 7.56 | 27, 22, 6.89 | 16, 9.36, 7.02 | 18, 11, 7.13 |
| category, 500 products, 10 per second, 1 ms to the database | 2.82, 0.49, 0.59 | 2.79, 0.49, 0.61 | 4.04, 1.31, 1.29 | 4.20, 1.21, 1.33 |  |  | 3.55, 1.65, 1.60 | 3.62, 1.49, 1.48 | 3.55, 1.58, 1.54 | 3.48, 1.31, 1.53 |
| category, no limit, 500 products, 10 per second, 1 ms to the database | 5.95, 1.47, 3.37 | 6.32, 1.67, 3.50 | 8.02, 3.81, 2.92 | 8.02, 4.07, 2.98 |  |  | 10, 6.35, 3.65 | 9.99, 7.69, 3.75 | 7.79, 3.67, 3.55 | 8.10, 4.85, 3.73 |
| customers with their latest orders, 10 customers, 10 per second, 1 ms to the database | 4.24, 0.66, 0.99 | 4.37, 0.65, 0.99 | 6.51, 2.51, 1.13 | 6.91, 2.10, 1.18 |  |  | 5.55, 2.18, 1.06 | 5.78, 2.15, 1.18 | 5.13, 1.69, 1.08 | 5.13, 4.29, 1.12 |
| customers with their latest orders, queries in a loop, 10 customers, 10 per second, 1 ms to the database | 16, 1.06, 1.30 | 16, 1.06, 1.29 | 17, 2.58, 1.38 | 18, 2.61, 1.34 |  |  | 19, 4.71, 1.42 | 19, 4.03, 1.46 | 18, 3.05, 1.38 | 19, 3.50, 1.60 |
| customers with their latest orders, 50 customers with 1,000 orders each, 1 per second, 1 ms to the database | 34, 1.74, 30 | 36, 2.73, 32 | 100, 88, 41 | 109, 102, 45 | 126, 2.74, 124 | 131, 3.34, 134 | 42, 7.25, 36 | 44, 11, 39 | 42, 5.25, 37 | 43, 7.86, 38 |
| customers with their latest orders, no limit, 50 customers with 1,000 orders each, 1 per second, 1 ms to the database | 131, 80, 89 | 151, 106, 84 | 208, 197, 38 | 264, 246, 45 |  |  | 421, 350, 113 | 460, 385, 112 | 232, 169, 111 | 288, 207, 114 |
| customers with their latest orders, 50 customers with 1,000 orders each, indexes: also one on customer and order id, 1 per second, 1 ms to the database | 4.33, 1.86, 0.82 | 4.51, 2.43, 0.85 | 102, 87, 43 | 107, 98, 43 | 5.28, 3.06, 1.15 | 5.84, 2.83, 1.34 | 7.87, 7.85, 0.89 | 8.78, 10, 0.97 | 6.77, 6.04, 0.88 | 6.38, 2.09, 0.86 |
| customers with their latest orders, queries in a loop, 50 customers with 1,000 orders each, indexes: also one on customer and order id, 1 per second, 1 ms to the database | 64, 4.43, 2.55 | 64, 4.27, 2.63 | 68, 11, 2.67 | 72, 16, 2.74 |  |  | 75, 20, 2.69 | 75, 16, 2.74 | 72, 14, 2.81 | 71, 10, 2.76 |
| customers with their latest orders, 50 customers, 1 per second, 1 ms to the database | 6.64, 1.73, 3.13 | 6.84, 1.21, 3.46 | 11, 7.54, 3.69 | 12, 9.60, 3.95 | 12, 3.13, 7.96 | 13, 2.39, 9.33 | 10, 6.68, 3.80 | 11, 11, 3.50 | 8.69, 4.91, 3.51 | 9.31, 2.46, 3.81 |
| customers with their latest orders, orders in a second statement, 50 customers, indexes: without the one on the customer, 1 per second, 1 ms to the database | 28, 2.11, 23 | 29, 1.66, 25 |  |  |  |  |  |  |  |  |
| customers with their latest orders, 50 customers, 10 per second, 1 ms to the database | 6.71, 1.16, 3.26 | 6.77, 1.09, 3.28 | 11, 5.12, 3.87 | 11, 4.55, 3.84 | 12, 1.61, 7.92 | 13, 3.15, 8.83 | 9.22, 3.93, 3.76 | 9.04, 4.62, 3.79 | 8.02, 2.48, 3.72 | 7.94, 1.91, 3.43 |
| customers with their latest orders, no limit, 50 customers, 10 per second, 1 ms to the database | 13, 5.25, 6.99 | 13, 6.42, 6.36 | 14, 8.42, 3.77 | 15, 11, 3.46 |  |  | 27, 21, 7.96 | 30, 22, 7.96 | 18, 10, 8.21 | 19, 11, 7.87 |
| customers with their latest orders, queries in a loop, 50 customers, 10 per second, 1 ms to the database | 65, 3.04, 5.11 | 66, 3.81, 5.13 | 69, 7.03, 5.14 | 71, 9.35, 5.07 |  |  | 77, 15, 5.88 | 78, 16, 5.87 | 72, 10, 5.32 | 73, 11, 6.09 |
| customers with their latest orders, 50 customers, indexes: also one on customer and order id, 10 per second, 1 ms to the database | 4.16, 1.19, 0.71 | 4.20, 0.99, 0.70 | 11, 6.48, 3.96 | 11, 5.50, 3.84 | 4.88, 1.58, 1.01 | 5.55, 2.28, 1.15 | 6.19, 3.51, 0.82 | 6.32, 3.34, 0.88 | 5.23, 2.40, 0.86 | 5.44, 2.28, 0.83 |
| customers with their latest orders, 50 customers, 10 per second, 5 ms to the database | 14, 1.10, 3.01 | 15, 1.02, 3.13 | 24, 5.81, 3.87 | 24, 5.12, 3.85 |  |  | 17, 3.41, 3.31 | 17, 3.16, 3.54 | 16, 2.36, 3.46 | 16, 2.08, 3.45 |
| customers with their latest orders, queries in a loop, 50 customers, 10 per second, 5 ms to the database | 274, 3.04, 5.60 | 274, 3.95, 6.00 | 280, 7.24, 5.91 | 283, 9.16, 5.93 |  |  | 288, 15, 6.51 | 286, 15, 6.00 | 283, 11, 6.12 | 283, 9.23, 6.18 |
| import a customer, 2 orders, 10 per second, 1 ms to the database | 8.02, 0.73, 0.38 | 8.18, 0.78, 0.39 | 12, 2.00, 0.49 | 13, 2.36, 0.45 |  |  | 12, 2.84, 0.43 | 12, 3.40, 0.43 | 12, 2.62, 0.44 | 12, 2.06, 0.40 |
| import a customer, 20 orders, 10 per second, 1 ms to the database | 8.43, 0.78, 0.74 | 8.78, 0.97, 0.75 | 55, 4.65, 1.73 | 57, 6.16, 1.95 |  |  | 58, 10, 1.85 | 59, 9.66, 1.96 | 58, 8.32, 1.86 | 57, 7.66, 1.76 |
| import a customer, 20 orders, 10 per second, 5 ms to the database | 33, 0.90, 0.73 | 33, 0.85, 0.80 | 239, 4.99, 2.51 | 239, 6.29, 2.23 |  |  | 236, 8.46, 2.30 | 239, 11, 2.37 | 236, 7.79, 2.42 | 236, 8.16, 2.22 |
| load a price list, 10 products, 10 per second, 1 ms to the database | 3.41, 0.50, 0.29 | 3.58, 0.57, 0.29 | 18, 2.76, 0.58 | 19, 3.10, 0.60 |  |  | 20, 5.60, 0.58 | 20, 5.70, 0.57 | 19, 4.64, 0.59 | 19, 3.89, 0.55 |
| load a price list, 100 products, 5 per second, 1 ms to the database | 4.55, 0.87, 1.20 | 4.51, 0.71, 1.14 | 134, 16, 4.15 | 137, 17, 4.14 |  |  | 150, 34, 3.91 | 156, 39, 4.53 | 142, 25, 4.00 | 140, 22, 4.00 |
| load a price list, 100 products, 5 per second, 5 ms to the database | 13, 0.89, 1.10 | 12, 0.65, 1.04 | 556, 17, 5.19 | 556, 18, 4.83 |  |  | 567, 35, 4.60 | 573, 37, 4.65 | 562, 27, 4.65 | 556, 22, 4.39 |
| order by tracking number, 50,000 orders, young shop, 10 per second, 1 ms to the database | 3.15, 0.52, 0.16 | 3.34, 0.58, 0.20 | 3.69, 1.65, 0.17 | 3.73, 1.00, 0.16 |  |  | 3.96, 1.52, 0.22 | 3.88, 1.16, 0.20 | 3.77, 1.36, 0.17 | 3.77, 1.03, 0.17 |
| order by tracking number, 50,000 orders, indexes: without the one on the tracking number, young shop, 10 per second, 1 ms to the database | 4.16, 0.49, 1.09 | 4.37, 0.58, 1.19 | 5.08, 1.70, 1.12 | 4.74, 0.99, 1.12 |  |  | 4.69, 1.39, 1.15 | 5.03, 1.11, 1.15 | 4.78, 1.23, 1.13 | 4.78, 0.97, 1.12 |
| order by tracking number, 550,000 orders, 10 per second, 1 ms to the database | 3.12, 0.45, 0.17 | 3.34, 0.55, 0.17 | 3.55, 0.87, 0.17 | 3.84, 1.01, 0.18 |  |  | 3.96, 1.47, 0.18 | 3.96, 1.14, 0.18 | 3.66, 1.22, 0.18 | 3.88, 3.27, 0.18 |
| order by tracking number, 550,000 orders, indexes: without the one on the tracking number, 10 per second, 1 ms to the database | 25, 0.62, 23 | 27, 2.04, 24 | 27, 1.51, 25 | 30, 4.42, 27 |  |  | 28, 1.49, 24 | 28, 2.76, 25 | 26, 1.35, 23 | 44, 1.20, 42 |
| sales by day, 7 days, 10 per second, 1 ms to the database | 4.78, 0.53, 1.77 | 4.93, 0.88, 1.57 | 5.23, 0.97, 1.71 | 5.44, 1.83, 1.65 |  |  | 5.66, 2.03, 1.76 | 6.01, 2.50, 1.70 | 5.23, 1.70, 1.56 | 5.44, 1.54, 1.66 |
| sales by day, adding up in the app, 7 days, 10 per second, 1 ms to the database | 6.07, 3.71, 1.17 | 7.71, 5.03, 1.15 | 8.18, 6.43, 1.39 | 9.31, 7.98, 1.43 |  |  | 23, 24, 1.24 | 27, 26, 1.22 | 9.99, 8.27, 1.18 | 12, 11, 1.29 |
| sales by day, 30 days, 5 per second, 1 ms to the database | 9.79, 0.64, 6.69 | 9.89, 0.63, 6.78 | 10, 1.47, 7.05 | 10, 1.17, 6.95 |  |  | 11, 2.13, 7.02 | 11, 2.81, 7.14 | 11, 2.04, 6.92 | 11, 1.51, 6.78 |
| sales by day, adding up in the app, 30 days, 5 per second, 1 ms to the database | 16, 15, 4.64 | 22, 20, 5.07 | 22, 25, 6.10 | 28, 28, 4.94 |  |  | 92, 97, 5.40 | 107, 113, 4.89 | 31, 33, 4.86 | 40, 40, 5.17 |
| customers with their latest orders, orders in raw SQL, 50 customers with 1,000 orders each, indexes: also one on customer and order id, 1 per second, 1 ms to the database |  |  | 6.19, 3.47, 0.67 | 6.77, 5.17, 0.68 |  |  |  |  |  |  |
| customers with their latest orders, 50 customers, indexes: without the one on the customer, 1 per second, 1 ms to the database |  |  | 32, 7.33, 26 | 37, 11, 28 | 456, 3.14, 449 | 499, 3.89, 507 | 456, 6.83, 449 | 479, 13, 471 | 479, 4.81, 480 | 460, 6.03, 456 |
| import a customer, three creates, 2 orders, 10 per second, 1 ms to the database |  |  | 9.41, 2.23, 0.43 | 9.89, 3.54, 0.38 |  |  | 9.50, 2.56, 0.43 | 10, 3.13, 0.43 | 8.95, 2.34, 0.35 | 9.22, 1.86, 0.37 |
| import a customer, three creates, 20 orders, 10 per second, 1 ms to the database |  |  | 11, 4.13, 0.75 | 12, 4.09, 0.78 |  |  | 11, 3.47, 0.79 | 11, 3.10, 0.76 | 10, 3.01, 0.83 | 9.99, 2.21, 0.74 |
| import a customer, three creates, 20 orders, 10 per second, 5 ms to the database |  |  | 36, 4.47, 0.88 | 36, 4.04, 0.72 |  |  | 35, 3.63, 0.78 | 36, 3.70, 0.86 | 34, 2.84, 0.78 | 34, 2.16, 0.76 |
| load a price list, one SQL statement, 10 products, 10 per second, 1 ms to the database |  |  | 3.84, 1.19, 0.36 | 4.16, 1.20, 0.33 |  |  | 4.12, 2.33, 0.35 | 4.24, 1.11, 0.32 | 3.96, 1.23, 0.32 | 3.96, 0.90, 0.31 |
| load a price list, one SQL statement, 100 products, 5 per second, 1 ms to the database |  |  | 4.93, 2.03, 1.27 | 5.28, 2.71, 1.24 |  |  | 5.18, 1.76, 1.25 | 5.50, 2.41, 1.49 | 5.08, 2.50, 1.26 | 5.13, 1.04, 1.24 |
| load a price list, one SQL statement, 100 products, 5 per second, 5 ms to the database |  |  | 13, 2.52, 1.35 | 13, 3.32, 1.11 |  |  | 13, 1.63, 1.20 | 13, 4.94, 1.08 | 13, 2.74, 1.27 | 13, 1.20, 1.26 |
| all orders, ids first, page 1,000, 10 per second, 1 ms to the database |  |  |  |  |  |  | 6.91, 2.29, 1.17 | 7.26, 2.63, 1.22 | 6.38, 1.77, 1.19 | 6.51, 1.71, 1.22 |
| all orders, ids first, page 2, 10 per second, 1 ms to the database |  |  |  |  |  |  | 6.51, 3.27, 0.37 | 6.07, 2.01, 0.42 | 5.66, 1.80, 0.35 | 5.55, 1.41, 0.36 |

Payments beside 10 product pages per second: median response time and p95 of each of the two, in ms. Here, the requests that fail are a result, too

|  | pg 8.23.1, Bun | pg 8.23.1, Node | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| check out with a payment, 10 checkouts per second | 306, 306 | 306, 306 | 319, 322 | 319, 322 | 319, 322 | 322, 328 | 319, 322 | 319, 322 |
| check out with a payment, payment in the transaction, 10 checkouts per second | 306, 306 | 306, 306 | 319, 322 | 319, 322 | 319, 322 | 319, 322 | 319, 322 | 319, 322 |
| check out with a payment, 50 checkouts per second | 303, 306 | 303, 306 | 319, 322 | 319, 325 | 319, 322 | 319, 328 | 319, 322 | 319, 322 |
| check out with a payment, payment in the transaction, 50 checkouts per second | 4868, 9481 (33.99% failed) | 4916, 9481 (34.12% failed) | 3019, 3611 (30.55% failed) | 2706, 3205 (32.23% failed) | 4916, 9387 (39.72% failed) | 4916, 9481 (41.81% failed) | 4868, 9387 (39.51% failed) | 4868, 9387 (39.78% failed) |
| product page, 10 checkouts per second | 1.97, 2.53 | 2.25, 2.94 | 3.41, 4.88 | 3.73, 4.88 | 2.94, 3.80 | 3.41, 5.23 | 2.61, 3.31 | 2.66, 3.38 |
| product page, payment in the transaction, 10 checkouts per second | 2.29, 3.12 | 2.09, 2.74 | 3.80, 5.34 | 3.55, 4.88 | 2.88, 4.04 | 3.24, 5.03 | 2.94, 4.37 | 2.88, 4.64 |
| product page, 50 checkouts per second | 1.82, 2.16 | 1.84, 2.14 | 3.48, 5.13 | 3.62, 6.26 | 2.46, 3.38 | 2.77, 5.55 | 2.61, 3.69 | 2.63, 3.77 |
| product page, payment in the transaction, 50 checkouts per second | 2331, 8498 (1.67% failed) | 2196, 9021 (3.68% failed) | 2788, 3368 | 2426, 2989 | 2706, 8414 (5.02% failed) | 2549, 9294 (7.02% failed) | 2679, 8331 (5.69% failed) | 2706, 8331 (5.02% failed) |

Slow queries: the number of queries, and how many stand in the longest chain

|  | pg 8.23.1 | Prisma 7 7.10.1 | Prisma 7 7.10.1, relationJoins | Prisma 8 8.0.1 (latest) | Prisma 8 8.1.0-dev.51 (dev) |
| --- | ---: | ---: | ---: | ---: | ---: |
| add new products, 10 products | 2, 2 | 2, 2 |  | 2, 2 | 2, 2 |
| add new products, creates in a loop, 10 products | 11, 11 | 11, 11 |  | 11, 11 | 11, 11 |
| add new products, 100 products | 2, 2 | 2, 2 |  | 2, 2 | 2, 2 |
| add new products, creates in a loop, 100 products | 101, 101 | 101, 101 |  | 101, 101 | 101, 101 |
| all orders, 10 orders | 2, 2 | 3, 3 |  | 2, 2 | 2, 2 |
| all orders, concurrent lookups, 10 orders | 12, 3 | 3, 3 |  | 12, 3 | 12, 3 |
| all orders, 50 orders | 2, 2 | 3, 3 |  | 2, 2 | 2, 2 |
| all orders, concurrent lookups, 50 orders | 52, 7 | 3, 3 |  | 52, 7 | 52, 7 |
| all orders, page 1,000 | 2, 2 | 3, 3 |  | 2, 2 | 2, 2 |
| all orders, offset, page 1,000 | 2, 2 | 3, 3 |  | 2, 2 | 2, 2 |
| all orders, page 2 | 2, 2 | 3, 3 |  | 2, 2 | 2, 2 |
| all orders, offset, page 2 | 2, 2 | 3, 3 |  | 2, 2 | 2, 2 |
| category, 2,000 products | 1, 1 | 3, 2 |  | 2, 1 | 2, 1 |
| category, no limit, 2,000 products | 1, 1 | 2, 2 |  | 1, 1 | 1, 1 |
| category, 500 products | 1, 1 | 3, 2 |  | 2, 1 | 2, 1 |
| category, no limit, 500 products | 1, 1 | 2, 2 |  | 1, 1 | 1, 1 |
| check out with a payment, 10 checkouts per second | 3, 3 | 14, 14 |  | 13, 13 | 13, 13 |
| check out with a payment, payment in the transaction, 10 checkouts per second | 4, 4 | 13, 13 |  | 12, 12 | 12, 12 |
| check out with a payment, 50 checkouts per second | 3, 3 | 14, 14 |  | 13, 13 | 13, 13 |
| check out with a payment, payment in the transaction, 50 checkouts per second | 4, 4 | 13, 13 |  | 12, 12 | 12, 12 |
| customers with their latest orders, 10 customers | 2, 2 | 3, 3 |  | 2, 2 | 2, 2 |
| customers with their latest orders, queries in a loop, 10 customers | 12, 12 | 12, 12 |  | 12, 12 | 12, 12 |
| customers with their latest orders, 50 customers with 1,000 orders each | 2, 2 | 3, 3 | 2, 2 | 2, 2 | 2, 2 |
| customers with their latest orders, no limit, 50 customers with 1,000 orders each | 2, 2 | 3, 3 |  | 2, 2 | 2, 2 |
| customers with their latest orders, 50 customers with 1,000 orders each, indexes: also one on customer and order id | 2, 2 | 3, 3 | 2, 2 | 2, 2 | 2, 2 |
| customers with their latest orders, queries in a loop, 50 customers with 1,000 orders each, indexes: also one on customer and order id | 52, 52 | 52, 52 |  | 52, 52 | 52, 52 |
| customers with their latest orders, 50 customers | 2, 2 | 3, 3 | 2, 2 | 2, 2 | 2, 2 |
| customers with their latest orders, queries in a loop, 50 customers | 52, 52 | 52, 52 |  | 52, 52 | 52, 52 |
| customers with their latest orders, no limit, 50 customers | 2, 2 | 3, 3 |  | 2, 2 | 2, 2 |
| customers with their latest orders, 50 customers, indexes: also one on customer and order id | 2, 2 | 3, 3 | 2, 2 | 2, 2 | 2, 2 |
| customers with their latest orders, orders in a second statement, 50 customers, indexes: without the one on the customer | 3, 3 |  |  |  |  |
| import a customer, 2 orders | 6, 6 | 9, 9 |  | 8, 8 | 8, 8 |
| import a customer, 20 orders | 6, 6 | 45, 45 |  | 44, 44 | 44, 44 |
| load a price list, 10 products | 2, 2 | 13, 13 |  | 13, 13 | 13, 13 |
| load a price list, 100 products | 2, 2 | 103, 103 |  | 103, 103 | 103, 103 |
| order by tracking number, 50,000 orders, young shop | 2, 2 | 2, 2 |  | 2, 2 | 2, 2 |
| order by tracking number, 50,000 orders, indexes: without the one on the tracking number, young shop | 2, 2 | 2, 2 |  | 2, 2 | 2, 2 |
| order by tracking number, 550,000 orders | 2, 2 | 2, 2 |  | 2, 2 | 2, 2 |
| order by tracking number, 550,000 orders, indexes: without the one on the tracking number | 2, 2 | 2, 2 |  | 2, 2 | 2, 2 |
| sales by day, 7 days | 2, 2 | 2, 2 |  | 2, 2 | 2, 2 |
| sales by day, adding up in the app, 7 days | 2, 2 | 2, 2 |  | 2, 2 | 2, 2 |
| sales by day, 30 days | 2, 2 | 2, 2 |  | 2, 2 | 2, 2 |
| sales by day, adding up in the app, 30 days | 2, 2 | 2, 2 |  | 2, 2 | 2, 2 |
| customers with their latest orders, orders in raw SQL, 50 customers with 1,000 orders each, indexes: also one on customer and order id |  | 3, 3 |  |  |  |
| customers with their latest orders, 50 customers, indexes: without the one on the customer |  | 3, 3 | 2, 2 | 2, 2 | 2, 2 |
| import a customer, three creates, 2 orders |  | 6, 6 |  | 6, 6 | 6, 6 |
| import a customer, three creates, 20 orders |  | 6, 6 |  | 6, 6 | 6, 6 |
| load a price list, one SQL statement, 10 products |  | 2, 2 |  | 2, 2 | 2, 2 |
| load a price list, one SQL statement, 100 products |  | 2, 2 |  | 2, 2 | 2, 2 |
| all orders, ids first, page 1,000 |  |  |  | 3, 3 | 3, 3 |
| all orders, ids first, page 2 |  |  |  | 3, 3 | 3, 3 |

Slow queries: rows that the database looked at → rows that it returned, and their bytes

|  | pg 8.23.1, Bun | pg 8.23.1, Node | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 7 7.10.1, relationJoins | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| add new products, 10 products | 1 → 1, 95 bytes | 1 → 1, 95 bytes | 1 → 1, 95 bytes | 1 → 1, 95 bytes |  | 1 → 1, 95 bytes | 1 → 1, 95 bytes | 1 → 1, 95 bytes | 1 → 1, 95 bytes |
| add new products, creates in a loop, 10 products | 1 → 1, 95 bytes | 1 → 1, 95 bytes | 1 → 11, 6626 bytes | 1 → 11, 6626 bytes |  | 1 → 11, 6626 bytes | 1 → 11, 6627 bytes | 1 → 11, 6625 bytes | 1 → 11, 6627 bytes |
| add new products, 100 products | 1 → 1, 93 bytes | 1 → 1, 93 bytes | 1 → 1, 93 bytes | 1 → 1, 93 bytes |  | 1 → 1, 93 bytes | 1 → 1, 93 bytes | 1 → 1, 93 bytes | 1 → 1, 93 bytes |
| add new products, creates in a loop, 100 products | 1 → 1, 93 bytes | 1 → 1, 93 bytes | 1 → 101, 65568 bytes | 1 → 101, 65564 bytes |  | 1 → 101, 65565 bytes | 1 → 101, 65565 bytes | 1 → 101, 65564 bytes | 1 → 101, 65566 bytes |
| all orders, 10 orders | 21 → 11, 1529 bytes | 21 → 11, 1529 bytes | 23 → 21, 1447 bytes | 23 → 21, 1447 bytes |  | 21 → 11, 1549 bytes | 21 → 11, 1549 bytes | 21 → 11, 1549 bytes | 21 → 11, 1549 bytes |
| all orders, concurrent lookups, 10 orders | 21 → 21, 1369 bytes | 21 → 21, 1369 bytes | 23 → 21, 1447 bytes | 23 → 21, 1447 bytes |  | 21 → 21, 1369 bytes | 21 → 21, 1369 bytes | 21 → 21, 1369 bytes | 21 → 21, 1369 bytes |
| all orders, 50 orders | 101 → 51, 7284 bytes | 101 → 51, 7284 bytes | 102 → 100, 6819 bytes | 102 → 100, 6819 bytes |  | 101 → 51, 7384 bytes | 101 → 51, 7384 bytes | 101 → 51, 7384 bytes | 101 → 51, 7384 bytes |
| all orders, concurrent lookups, 50 orders | 101 → 101, 6484 bytes | 101 → 101, 6484 bytes | 102 → 100, 6819 bytes | 102 → 100, 6819 bytes |  | 101 → 101, 6484 bytes | 101 → 101, 6484 bytes | 101 → 101, 6484 bytes | 101 → 101, 6484 bytes |
| all orders, page 1,000 | 41 → 21, 2970 bytes | 41 → 21, 2970 bytes | 43 → 41, 2807 bytes | 43 → 41, 2807 bytes |  | 41 → 21, 3010 bytes | 41 → 21, 3010 bytes | 41 → 21, 3010 bytes | 41 → 21, 3010 bytes |
| all orders, offset, page 1,000 | 20021 → 21, 2984 bytes | 20021 → 21, 2984 bytes | 20021 → 41, 2826 bytes | 20021 → 41, 2826 bytes |  | 40001 → 21, 3024 bytes | 40001 → 21, 3024 bytes | 40001 → 21, 3024 bytes | 40001 → 21, 3024 bytes |
| all orders, page 2 | 41 → 21, 2971 bytes | 41 → 21, 2971 bytes | 43 → 41, 2809 bytes | 43 → 41, 2809 bytes |  | 41 → 21, 3011 bytes | 41 → 21, 3011 bytes | 41 → 21, 3011 bytes | 41 → 21, 3011 bytes |
| all orders, offset, page 2 | 61 → 21, 2917 bytes | 61 → 21, 2916 bytes | 61 → 41, 2736 bytes | 61 → 41, 2735 bytes |  | 81 → 21, 2957 bytes | 81 → 21, 2958 bytes | 81 → 21, 2954 bytes | 81 → 21, 2957 bytes |
| category, 2,000 products | 2080 → 1, 3697 bytes | 2080 → 1, 3697 bytes | 14100 → 41, 2815 bytes | 14100 → 41, 2815 bytes |  | 14142 → 21, 2795 bytes | 14142 → 21, 2795 bytes | 14142 → 21, 2795 bytes | 14142 → 21, 2795 bytes |
| category, no limit, 2,000 products | 15000 → 2000, 272406 bytes | 15000 → 2000, 272406 bytes | 15000 → 4000, 272930 bytes | 15000 → 4000, 272930 bytes |  | 15021 → 2000, 272406 bytes | 15021 → 2000, 272406 bytes | 15021 → 2000, 272406 bytes | 15021 → 2000, 272406 bytes |
| category, 500 products | 599 → 1, 3666 bytes | 599 → 1, 3666 bytes | 7622 → 41, 2884 bytes | 7622 → 41, 2884 bytes |  | 7845 → 21, 2844 bytes | 7845 → 21, 2844 bytes | 7845 → 21, 2844 bytes | 7845 → 21, 2844 bytes |
| category, no limit, 500 products | 9495 → 499, 70342 bytes | 9495 → 499, 70342 bytes | 9619 → 998, 71207 bytes | 9619 → 998, 71207 bytes |  | 9516 → 499, 70342 bytes | 9516 → 499, 70342 bytes | 9516 → 499, 70342 bytes | 9516 → 499, 70342 bytes |
| check out with a payment, 10 checkouts per second | 12 → 3, 251 bytes | 12 → 3, 251 bytes | 16 → 11, 468 bytes | 16 → 11, 468 bytes |  | 15 → 4, 578 bytes | 15 → 4, 578 bytes | 15 → 4, 578 bytes | 15 → 4, 578 bytes |
| check out with a payment, payment in the transaction, 10 checkouts per second | 11 → 2, 171 bytes | 11 → 2, 171 bytes | 15 → 10, 390 bytes | 15 → 10, 390 bytes |  | 14 → 3, 500 bytes | 14 → 3, 500 bytes | 14 → 3, 500 bytes | 14 → 3, 499 bytes |
| check out with a payment, 50 checkouts per second | 12 → 3, 247 bytes | 12 → 3, 249 bytes | 16 → 11, 468 bytes | 16 → 11, 468 bytes |  | 15 → 4, 575 bytes | 15 → 4, 575 bytes | 15 → 4, 575 bytes | 15 → 4, 575 bytes |
| check out with a payment, payment in the transaction, 50 checkouts per second | 11 → 2, 171 bytes | 11 → 2, 171 bytes | 15 → 10, 387 bytes | 15 → 10, 387 bytes |  | 14 → 3, 499 bytes | 14 → 3, 498 bytes | 14 → 3, 499 bytes | 14 → 3, 499 bytes |
| customers with their latest orders, 10 customers | 511 → 11, 5143 bytes | 511 → 11, 5143 bytes | 511 → 511, 47220 bytes | 511 → 511, 47220 bytes |  | 511 → 11, 5485 bytes | 511 → 11, 5485 bytes | 511 → 11, 5485 bytes | 511 → 11, 5485 bytes |
| customers with their latest orders, queries in a loop, 10 customers | 511 → 38, 3534 bytes | 511 → 38, 3534 bytes | 511 → 38, 3534 bytes | 511 → 38, 3534 bytes |  | 511 → 38, 3534 bytes | 511 → 38, 3534 bytes | 511 → 38, 3534 bytes | 511 → 38, 3534 bytes |
| customers with their latest orders, 50 customers with 1,000 orders each | 50051 → 51, 27191 bytes | 50051 → 51, 27191 bytes | 50051 → 50051, 4629567 bytes | 50051 → 50051, 4629567 bytes | 50051 → 51, 28641 bytes | 50051 → 51, 29091 bytes | 50051 → 51, 29091 bytes | 50051 → 51, 29091 bytes | 50051 → 51, 29091 bytes |
| customers with their latest orders, no limit, 50 customers with 1,000 orders each | 50051 → 51, 7505006 bytes | 50051 → 51, 7505006 bytes | 50051 → 50051, 4629567 bytes | 50051 → 50051, 4629567 bytes |  | 50051 → 51, 8105109 bytes | 50051 → 51, 8105109 bytes | 50051 → 51, 8105109 bytes | 50051 → 51, 8105109 bytes |
| customers with their latest orders, 50 customers with 1,000 orders each, indexes: also one on customer and order id | 201 → 51, 27191 bytes | 201 → 51, 27191 bytes | 50051 → 50051, 4629567 bytes | 50051 → 50051, 4629567 bytes | 201 → 51, 28641 bytes | 201 → 51, 29091 bytes | 201 → 51, 29091 bytes | 201 → 51, 29091 bytes | 201 → 51, 29091 bytes |
| customers with their latest orders, queries in a loop, 50 customers with 1,000 orders each, indexes: also one on customer and order id | 201 → 201, 18241 bytes | 201 → 201, 18241 bytes | 201 → 201, 18241 bytes | 201 → 201, 18241 bytes |  | 201 → 201, 18241 bytes | 201 → 201, 18241 bytes | 201 → 201, 18241 bytes | 201 → 201, 18241 bytes |
| customers with their latest orders, 50 customers | 2551 → 51, 25186 bytes | 2551 → 51, 25186 bytes | 2551 → 2551, 234092 bytes | 2551 → 2551, 234092 bytes | 2551 → 51, 26491 bytes | 2551 → 51, 26896 bytes | 2551 → 51, 26896 bytes | 2551 → 51, 26896 bytes | 2551 → 51, 26896 bytes |
| customers with their latest orders, queries in a loop, 50 customers | 2551 → 186, 17131 bytes | 2551 → 186, 17131 bytes | 2551 → 186, 17131 bytes | 2551 → 186, 17131 bytes |  | 2551 → 186, 17131 bytes | 2551 → 186, 17131 bytes | 2551 → 186, 17131 bytes | 2551 → 186, 17131 bytes |
| customers with their latest orders, no limit, 50 customers | 2551 → 51, 378110 bytes | 2551 → 51, 378110 bytes | 2551 → 2551, 234092 bytes | 2551 → 2551, 234092 bytes |  | 2551 → 51, 408200 bytes | 2551 → 51, 408200 bytes | 2551 → 51, 408200 bytes | 2551 → 51, 408200 bytes |
| customers with their latest orders, 50 customers, indexes: also one on customer and order id | 186 → 51, 25186 bytes | 186 → 51, 25186 bytes | 2551 → 2551, 234092 bytes | 2551 → 2551, 234092 bytes | 186 → 51, 26491 bytes | 186 → 51, 26896 bytes | 186 → 51, 26896 bytes | 186 → 51, 26896 bytes | 186 → 51, 26896 bytes |
| customers with their latest orders, orders in a second statement, 50 customers, indexes: without the one on the customer | 550192 → 186, 17806 bytes | 550192 → 186, 17806 bytes |  |  |  |  |  |  |  |
| import a customer, 2 orders | 1 → 4, 310 bytes | 1 → 4, 310 bytes | 2 → 7, 310 bytes | 2 → 7, 310 bytes |  | 1 → 4, 258 bytes | 1 → 4, 258 bytes | 1 → 4, 258 bytes | 1 → 4, 258 bytes |
| import a customer, 20 orders | 1 → 22, 1082 bytes | 1 → 22, 1084 bytes | 2 → 43, 940 bytes | 2 → 43, 940 bytes |  | 1 → 22, 563 bytes | 1 → 22, 564 bytes | 1 → 22, 564 bytes | 1 → 22, 564 bytes |
| load a price list, 10 products | 1 → 1, 95 bytes | 1 → 1, 95 bytes | 1 → 11, 4163 bytes | 1 → 11, 4162 bytes |  | 1 → 11, 4178 bytes | 1 → 11, 4178 bytes | 1 → 11, 4178 bytes | 1 → 11, 4178 bytes |
| load a price list, 100 products | 1 → 1, 95 bytes | 1 → 1, 95 bytes | 1 → 101, 40965 bytes | 1 → 101, 40966 bytes |  | 1 → 101, 41019 bytes | 1 → 101, 41019 bytes | 1 → 101, 41019 bytes | 1 → 101, 41019 bytes |
| order by tracking number, 50,000 orders, young shop | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes |  | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes |
| order by tracking number, 50,000 orders, indexes: without the one on the tracking number, young shop | 33012 → 2, 190 bytes | 33012 → 2, 190 bytes | 33012 → 2, 190 bytes | 33012 → 2, 190 bytes |  | 33012 → 2, 190 bytes | 33012 → 2, 190 bytes | 33012 → 2, 190 bytes | 33012 → 2, 190 bytes |
| order by tracking number, 550,000 orders | 2 → 2, 193 bytes | 2 → 2, 193 bytes | 2 → 2, 193 bytes | 2 → 2, 193 bytes |  | 2 → 2, 193 bytes | 2 → 2, 193 bytes | 2 → 2, 193 bytes | 2 → 2, 193 bytes |
| order by tracking number, 550,000 orders, indexes: without the one on the tracking number | 549872 → 2, 193 bytes | 549872 → 2, 193 bytes | 549872 → 2, 193 bytes | 549872 → 2, 193 bytes |  | 549872 → 2, 193 bytes | 549872 → 2, 193 bytes | 549872 → 2, 193 bytes | 549872 → 2, 193 bytes |
| sales by day, 7 days | 3361 → 8, 375 bytes | 3361 → 8, 375 bytes | 3361 → 8, 375 bytes | 3361 → 8, 375 bytes |  | 3361 → 8, 375 bytes | 3361 → 8, 375 bytes | 3361 → 8, 375 bytes | 3361 → 8, 375 bytes |
| sales by day, adding up in the app, 7 days | 3361 → 3361, 154987 bytes | 3361 → 3361, 154987 bytes | 3361 → 3361, 188587 bytes | 3361 → 3361, 188587 bytes |  | 3361 → 3361, 154987 bytes | 3361 → 3361, 154987 bytes | 3361 → 3361, 154987 bytes | 3361 → 3361, 154987 bytes |
| sales by day, 30 days | 14401 → 31, 1295 bytes | 14401 → 31, 1295 bytes | 14401 → 31, 1295 bytes | 14401 → 31, 1295 bytes |  | 14401 → 31, 1295 bytes | 14401 → 31, 1295 bytes | 14401 → 31, 1295 bytes | 14401 → 31, 1295 bytes |
| sales by day, adding up in the app, 30 days | 14401 → 14401, 663910 bytes | 14401 → 14401, 663910 bytes | 14401 → 14401, 807910 bytes | 14401 → 14401, 807910 bytes |  | 14401 → 14401, 663910 bytes | 14401 → 14401, 663910 bytes | 14401 → 14401, 663910 bytes | 14401 → 14401, 663910 bytes |
| customers with their latest orders, orders in raw SQL, 50 customers with 1,000 orders each, indexes: also one on customer and order id |  |  | 201 → 201, 18241 bytes | 201 → 201, 18241 bytes |  |  |  |  |  |
| customers with their latest orders, 50 customers, indexes: without the one on the customer |  |  | 550192 → 2551, 234092 bytes | 550192 → 2551, 234092 bytes | 6657936 → 51, 26491 bytes | 6661436 → 51, 26896 bytes | 6661436 → 51, 26896 bytes | 6661436 → 51, 26896 bytes | 6661436 → 51, 26896 bytes |
| import a customer, three creates, 2 orders |  |  | 1 → 4, 310 bytes | 1 → 4, 310 bytes |  | 1 → 4, 310 bytes | 1 → 4, 310 bytes | 1 → 4, 310 bytes | 1 → 4, 310 bytes |
| import a customer, three creates, 20 orders |  |  | 1 → 22, 1084 bytes | 1 → 22, 1084 bytes |  | 1 → 22, 1084 bytes | 1 → 22, 1084 bytes | 1 → 22, 1084 bytes | 1 → 22, 1083 bytes |
| load a price list, one SQL statement, 10 products |  |  | 1 → 1, 95 bytes | 1 → 1, 95 bytes |  | 1 → 1, 95 bytes | 1 → 1, 95 bytes | 1 → 1, 95 bytes | 1 → 1, 95 bytes |
| load a price list, one SQL statement, 100 products |  |  | 1 → 1, 95 bytes | 1 → 1, 95 bytes |  | 1 → 1, 95 bytes | 1 → 1, 95 bytes | 1 → 1, 95 bytes | 1 → 1, 95 bytes |
| all orders, ids first, page 1,000 |  |  |  |  |  | 20041 → 41, 3364 bytes | 20041 → 41, 3364 bytes | 20041 → 41, 3364 bytes | 20041 → 41, 3364 bytes |
| all orders, ids first, page 2 |  |  |  |  |  | 81 → 41, 3297 bytes | 81 → 41, 3298 bytes | 81 → 41, 3294 bytes | 81 → 41, 3297 bytes |

Slow queries: records in the answer of the server, and those that each tool loads for it

|  | In the answer | pg 8.23.1 | Prisma 7 7.10.1 | Prisma 7 7.10.1, relationJoins | Prisma 8 8.0.1 (latest) | Prisma 8 8.1.0-dev.51 (dev) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| add new products, 10 products | none | the same | the same |  | the same | the same |
| add new products, creates in a loop, 10 products | none | the same | 10 Product |  | 10 Product | 10 Product |
| add new products, 100 products | none | the same | the same |  | the same | the same |
| add new products, creates in a loop, 100 products | none | the same | 100 Product |  | 100 Product | 100 Product |
| all orders, 10 orders | 10 Customer, 10 Order | the same | the same |  | the same | the same |
| all orders, concurrent lookups, 10 orders | 10 Customer, 10 Order | the same | the same |  | the same | the same |
| all orders, 50 orders | 50 Customer, 50 Order | the same | 49 Customer, 50 Order |  | the same | the same |
| all orders, concurrent lookups, 50 orders | 50 Customer, 50 Order | the same | 49 Customer, 50 Order |  | the same | the same |
| all orders, page 1,000 | 20 Customer, 20 Order | the same | the same |  | the same | the same |
| all orders, offset, page 1,000 | 20 Customer, 20 Order | the same | the same |  | the same | the same |
| all orders, ids first, page 1,000 | 20 Customer, 20 Order |  |  |  | 20 Customer, 40 Order | 20 Customer, 40 Order |
| all orders, page 2 | 20 Customer, 20 Order | the same | the same |  | the same | the same |
| all orders, offset, page 2 | 20 Customer, 20 Order | the same | the same |  | the same | the same |
| all orders, ids first, page 2 | 20 Customer, 20 Order |  |  |  | 20 Customer, 40 Order | 20 Customer, 40 Order |
| category, 2,000 products | 20 Picture, 20 Product | the same | the same |  | the same | the same |
| category, no limit, 2,000 products | 2000 Picture, 2000 Product | the same | the same |  | the same | the same |
| category, 500 products | 20 Picture, 20 Product | the same | the same |  | the same | the same |
| category, no limit, 500 products | 499 Picture, 499 Product | the same | the same |  | the same | the same |
| check out with a payment, 10 checkouts per second | 1 Order | 2 Order | 1 Cart, 3 CartItem, 3 Order, 3 Product |  | 1 Cart, 2 Order, 3 CartItem, 3 Product | 1 Cart, 2 Order, 3 CartItem, 3 Product |
| check out with a payment, payment in the transaction, 10 checkouts per second | 1 Order | the same | 1 Cart, 2 Order, 3 CartItem, 3 Product |  | 1 Cart, 1 Order, 3 CartItem, 3 Product | 1 Cart, 1 Order, 3 CartItem, 3 Product |
| check out with a payment, 50 checkouts per second | 1 Order | 2 Order | 1 Cart, 3 CartItem, 3 Order, 3 Product |  | 1 Cart, 2 Order, 3 CartItem, 3 Product | 1 Cart, 2 Order, 3 CartItem, 3 Product |
| check out with a payment, payment in the transaction, 50 checkouts per second | 1 Order | the same | 1 Cart, 2 Order, 3 CartItem, 3 Product |  | 1 Cart, 1 Order, 3 CartItem, 3 Product | 1 Cart, 1 Order, 3 CartItem, 3 Product |
| customers with their latest orders, 10 customers | 10 Customer, 27 Order | the same | 10 Customer, 500 Order |  | the same | the same |
| customers with their latest orders, queries in a loop, 10 customers | 10 Customer, 27 Order | the same | the same |  | the same | the same |
| customers with their latest orders, 50 customers with 1,000 orders each | 50 Customer, 150 Order | the same | 50 Customer, 50000 Order | the same | the same | the same |
| customers with their latest orders, no limit, 50 customers with 1,000 orders each | 50 Customer, 50000 Order | the same | the same |  | the same | the same |
| customers with their latest orders, 50 customers with 1,000 orders each, indexes: also one on customer and order id | 50 Customer, 150 Order | the same | 50 Customer, 50000 Order | the same | the same | the same |
| customers with their latest orders, queries in a loop, 50 customers with 1,000 orders each, indexes: also one on customer and order id | 50 Customer, 150 Order | the same | the same |  | the same | the same |
| customers with their latest orders, orders in raw SQL, 50 customers with 1,000 orders each, indexes: also one on customer and order id | 50 Customer, 150 Order |  | the same |  |  |  |
| customers with their latest orders, 50 customers | 50 Customer, 135 Order | the same | 50 Customer, 2500 Order | the same | the same | the same |
| customers with their latest orders, queries in a loop, 50 customers | 50 Customer, 135 Order | the same | the same |  | the same | the same |
| customers with their latest orders, no limit, 50 customers | 50 Customer, 2500 Order | the same | the same |  | the same | the same |
| customers with their latest orders, 50 customers, indexes: also one on customer and order id | 50 Customer, 135 Order | the same | 50 Customer, 2500 Order | the same | the same | the same |
| customers with their latest orders, 50 customers, indexes: without the one on the customer | 50 Customer, 135 Order |  | 50 Customer, 2500 Order | the same | the same | the same |
| customers with their latest orders, orders in a second statement, 50 customers, indexes: without the one on the customer | 50 Customer, 135 Order | the same |  |  |  |  |
| import a customer, 2 orders | 1 Customer | 1 Customer, 2 Order | 2 Customer, 2 Order, 2 OrderItem |  | 1 Customer, 2 Order | 1 Customer, 2 Order |
| import a customer, three creates, 2 orders | 1 Customer |  | 1 Customer, 2 Order |  | 1 Customer, 2 Order | 1 Customer, 2 Order |
| import a customer, 20 orders | 1 Customer | 1 Customer, 20 Order | 2 Customer, 20 Order, 20 OrderItem |  | 1 Customer, 20 Order | 1 Customer, 20 Order |
| import a customer, three creates, 20 orders | 1 Customer |  | 1 Customer, 20 Order |  | 1 Customer, 20 Order | 1 Customer, 20 Order |
| load a price list, 10 products | none | the same | 10 Product |  | 10 Product | 10 Product |
| load a price list, one SQL statement, 10 products | none |  | the same |  | the same | the same |
| load a price list, 100 products | none | the same | 100 Product |  | 100 Product | 100 Product |
| load a price list, one SQL statement, 100 products | none |  | the same |  | the same | the same |
| order by tracking number, 50,000 orders, young shop | 1 Order | the same | the same |  | the same | the same |
| order by tracking number, 50,000 orders, indexes: without the one on the tracking number, young shop | 1 Order | the same | the same |  | the same | the same |
| order by tracking number, 550,000 orders | 1 Order | the same | the same |  | the same | the same |
| order by tracking number, 550,000 orders, indexes: without the one on the tracking number | 1 Order | the same | the same |  | the same | the same |
| sales by day, 7 days | none | the same | the same |  | the same | the same |
| sales by day, adding up in the app, 7 days | none | 3360 Order | 3360 Order |  | 3360 Order | 3360 Order |
| sales by day, 30 days | none | the same | the same |  | the same | the same |
| sales by day, adding up in the app, 30 days | none | 14400 Order | 14400 Order |  | 14400 Order | 14400 Order |

## All nights

| Began on | State | |
|---|---|---|
| 2027-01-01 | complete | [data](results/2027-01-01T11-06-44-471Z.json) |
| 2027-01-01 | complete | [data](results/2027-01-01T05-40-12-951Z.json) |
