# Trial nights of the shop

**These numbers are not for comparing tools, and not to be cited.** Every night, we measure an online shop, written with `pg`, Prisma 7, and the last release and the newest unreleased build of Prisma 8. We do that to find out how much the results vary. They vary a lot, because the machine shares its processor with other programs: from one run to the next, the order of two tools can turn round.

How it is measured stands in [the README](https://github.com/prisma/benchmarks/blob/performance-site/README.md#measure-it).

## The last night

Run 2027-01-01T05-40-12-951Z, on 4 cores with 12 GB of memory

Response time in ms: median, and 95th percentile if there are at least 200 answers

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, 100 per second | 3.15, 8.35 | 3.28, 9.89 | 2.56, 7.63 | 2.74, 8.18 | 2.46, 6.98 | 2.41, 6.91 | 1.95, 4.46 | 1.95, 4.42 |
| product page, 100 per second | 2.97, 3.88 | 3.09, 4.08 | 2.29, 3.03 | 2.43, 4.08 | 2.18, 2.85 | 2.16, 2.63 | 1.75, 2.22 | 1.75, 2.14 |
| category, 100 per second | 3.15, 3.80 | 3.28, 4.08 | 2.71, 3.80 | 2.88, 4.60 | 2.58, 4.00 | 2.56, 3.31 | 2.03, 2.46 | 2.01, 2.38 |
| add to cart, 100 per second | 6.71, 7.48 | 6.98, 8.43 | 6.07, 7.63 | 6.19, 8.52 | 5.89, 7.41 | 5.78, 7.19 | 4.12, 4.69 | 4.16, 4.55 |
| my orders, 100 per second | 5.72, 6.77 | 5.95, 7.87 | 3.96, 5.08 | 4.12, 6.26 | 3.77, 5.18 | 3.69, 4.37 | 3.31, 3.88 | 3.28, 3.80 |
| checkout, 100 per second | 17 | 18 | 17 | 18 | 17 | 16 | 3.24 | 3.24 |
| customers with their latest orders, 100 per second | 11 | 11 | 8.10 | 8.18 | 7.05 | 6.98 | 6.19 | 6.07 |
| customers with what they spent, 100 per second | 7.41 | 7.63 | 6.77 | 7.19 | 6.38 | 6.38 | 5.84 | 5.78 |
| next order to pack, 100 per second | 6.64 | 6.91 | 7.12 | 7.26 | 6.84 | 6.77 | 2.82 | 2.85 |
| whole traffic, 200 per second | 3.06, 8.18 | 3.15, 9.89 | 2.48, 7.71 | 2.50, 8.18 | 2.36, 6.98 | 2.31, 6.84 | 1.86, 4.33 | 1.86, 4.29 |
| product page, 200 per second | 2.91, 3.96 | 3.00, 4.37 | 2.22, 3.03 | 2.25, 3.84 | 2.09, 2.79 | 2.09, 2.53 | 1.67, 2.07 | 1.68, 1.99 |
| category, 200 per second | 3.06, 3.96 | 3.18, 4.98 | 2.61, 3.96 | 2.66, 4.60 | 2.50, 3.96 | 2.48, 3.48 | 1.95, 2.34 | 1.93, 2.22 |
| add to cart, 200 per second | 6.64, 7.87 | 6.91, 8.60 | 6.01, 7.79 | 6.07, 8.78 | 5.78, 7.63 | 5.78, 7.34 | 4.04, 4.60 | 4.08, 4.42 |
| my orders, 200 per second | 5.66, 7.12 | 5.89, 8.60 | 3.88, 5.44 | 3.92, 6.38 | 3.66, 5.23 | 3.62, 4.55 | 3.18, 3.77 | 3.21, 3.69 |
| checkout, 200 per second | 17, 21 | 18, 22 | 17, 21 | 18, 23 | 17, 20 | 16, 20 | 3.15, 3.69 | 3.18, 3.58 |
| customers with their latest orders, 200 per second | 11, 13 | 10, 14 | 7.94, 9.60 | 7.94, 9.79 | 6.98, 9.50 | 6.91, 8.43 | 6.07, 7.41 | 6.07, 6.91 |
| customers with what they spent, 200 per second | 7.26, 8.86 | 7.48, 9.04 | 6.77, 8.43 | 6.84, 9.04 | 6.19, 8.18 | 6.19, 7.19 | 5.66, 6.71 | 5.66, 6.64 |
| next order to pack, 200 per second | 6.51, 8.18 | 6.71, 9.60 | 6.98, 8.60 | 7.12, 9.50 | 6.77, 8.52 | 6.71, 8.10 | 2.71, 3.09 | 2.77, 3.00 |
| whole traffic, 400 per second | 3.06, 8.86 | 3.18, 10 | 2.50, 7.94 | 2.77, 13 | 2.36, 7.19 | 2.36, 7.12 | 1.80, 4.24 | 1.80, 4.24 |
| product page, 400 per second | 2.88, 5.13 | 3.00, 5.95 | 2.20, 3.48 | 2.34, 6.26 | 2.07, 3.03 | 2.07, 2.77 | 1.62, 1.97 | 1.63, 1.91 |
| category, 400 per second | 3.06, 4.93 | 3.18, 6.07 | 2.66, 4.42 | 2.91, 6.98 | 2.53, 4.12 | 2.50, 3.80 | 1.88, 2.20 | 1.88, 2.16 |
| add to cart, 400 per second | 6.64, 9.31 | 6.91, 10 | 6.19, 8.60 | 6.58, 12 | 5.89, 8.02 | 5.84, 7.79 | 3.96, 4.46 | 4.00, 4.42 |
| my orders, 400 per second | 5.66, 8.18 | 5.84, 9.04 | 3.92, 5.78 | 4.16, 8.95 | 3.66, 5.28 | 3.66, 4.98 | 3.15, 3.62 | 3.15, 3.58 |
| checkout, 400 per second | 18, 22 | 18, 24 | 18, 23 | 20, 31 | 17, 21 | 17, 21 | 3.09, 3.48 | 3.12, 3.44 |
| customers with their latest orders, 400 per second | 11, 13 | 11, 14 | 8.18, 10 | 8.60, 14 | 7.05, 9.13 | 7.05, 9.04 | 6.01, 7.05 | 5.95, 7.05 |
| customers with what they spent, 400 per second | 7.34, 9.60 | 7.56, 11 | 6.91, 9.22 | 7.41, 14 | 6.32, 8.95 | 6.32, 7.87 | 5.61, 6.77 | 5.55, 6.91 |
| next order to pack, 400 per second | 6.58, 9.79 | 6.77, 11 | 7.34, 9.79 | 7.87, 14 | 6.91, 9.41 | 6.91, 8.78 | 2.69, 3.03 | 2.71, 3.09 |
| whole traffic, 80% of its maximum | 5.44, 20 | 6.64, 39 | 4.42, 24 | 156, 3989 (0.50% failed) | 4.00, 51 | the tool failed | 2.53, 8.95 | 2.41, 7.94 |
| product page, 80% of its maximum | 4.29, 14 | 5.13, 34 | 3.38, 16 | 114, 3173 | 2.97, 44 | the tool failed | 1.97, 6.32 | 1.93, 5.39 |
| category, 80% of its maximum | 4.46, 15 | 5.34, 34 | 4.24, 17 | 119, 3142 | 3.96, 44 | the tool failed | 2.27, 6.77 | 2.20, 5.72 |
| add to cart, 80% of its maximum | 9.41, 31 | 11, 75 | 9.60, 44 | the tool failed | 8.78, 102 | the tool failed | 5.18, 16 | 5.08, 13 |
| my orders, 80% of its maximum | 8.18, 26 | 9.41, 60 | 5.89, 26 | 220, 6059 | 5.39, 86 | the tool failed | 3.96, 12 | 3.84, 10 |
| checkout, 80% of its maximum | 22, 34 | 25, 60 | 26, 56 | 474, 6059 | 24, 86 | the tool failed | 3.84, 12 | 3.80, 9.69 |
| customers with their latest orders, 80% of its maximum | 13, 28 | 14, 56 | 11, 31 | 177, 5940 | 11, 96 | the tool failed | 8.35, 19 | 7.87, 16 |
| customers with what they spent, 80% of its maximum | 9.50, 24 | 11, 51 | 9.69, 36 | 218, 5823 | 9.04, 96 | the tool failed | 7.48, 18 | 7.05, 15 |
| next order to pack, 80% of its maximum | 8.78, 20 | 10, 43 | 11, 31 | 162, 5823 | 10, 74 | the tool failed | 3.41, 11 | 3.34, 9.79 |
| product page, alone, 10 per second, young shop | 3.58, 4.00 | 3.96, 4.98 | 3.00, 3.44 | 3.24, 4.74 | 2.85, 3.24 | 3.18, 4.33 | 2.20, 2.53 | 2.25, 2.61 |
| order by tracking number, alone, 10 per second, young shop | 3.38, 3.73 | 3.84, 4.60 | 3.73, 4.16 | 4.12, 6.58 | 3.69, 4.88 | 4.04, 5.39 | 3.15, 4.74 | 3.18, 3.55 |
| all orders, alone, 10 per second | 4.93, 5.55 | 5.34, 5.84 | 4.46, 5.08 | 4.93, 7.34 | 4.12, 4.51 | 4.55, 6.32 | 3.51, 4.74 | 3.62, 3.96 |
| order by tracking number, alone, 10 per second | 3.51, 3.80 | 3.88, 4.16 | 3.77, 4.60 | 4.08, 4.98 | 3.84, 6.07 | 3.77, 4.20 | 3.12, 3.92 | 3.24, 3.58 |
| category, alone, 10 per second | 3.80, 4.12 | 4.08, 4.78 | 3.44, 4.04 | 3.73, 5.50 | 3.31, 4.33 | 3.69, 6.51 | 2.61, 3.09 | 2.69, 3.06 |
| my orders, alone, 10 per second, young shop | 6.26, 6.91 | 6.58, 7.87 | 4.64, 5.61 | 4.74, 7.56 | 4.55, 5.84 | 4.69, 6.26 | 3.66, 4.60 | 3.69, 4.24 |
| all orders, alone, 10 per second, young shop | 5.03, 5.34 | 5.28, 5.95 | 4.46, 4.88 | 4.74, 6.32 | 4.16, 4.60 | 4.29, 4.78 | 3.55, 3.84 | 3.58, 3.92 |
| add to cart, alone, 10 per second | 7.34, 7.87 | 7.71, 8.35 | 6.98, 8.60 | 7.87, 12 | 6.71, 8.18 | 6.98, 9.22 | 4.55, 4.98 | 4.78, 5.28 |
| product page, alone, 10 per second | 3.77, 4.46 | 3.96, 4.69 | 3.09, 3.62 | 3.48, 5.23 | 2.97, 3.48 | 3.24, 4.55 | 2.36, 3.58 | 2.38, 2.91 |
| customers with what they spent, alone, 10 per second | 8.02, 8.60 | 8.35, 9.04 | 7.71, 8.86 | 8.02, 10 | 7.12, 8.86 | 7.94, 13 | 6.38, 8.35 | 6.38, 7.12 |
| customers with what they spent, alone, 10 per second, young shop | 5.61, 6.13 | 6.13, 8.60 | 5.61, 6.13 | 6.07, 9.22 | 5.23, 5.84 | 5.61, 7.63 | 4.16, 5.84 | 4.37, 5.84 |
| customers with their latest orders, alone, 10 per second, young shop | 6.38, 8.10 | 6.71, 8.43 | 6.45, 7.63 | 6.64, 8.86 | 5.55, 7.26 | 5.89, 7.05 | 4.51, 6.19 | 4.42, 4.88 |
| my orders, alone, 10 per second | 6.51, 7.71 | 6.91, 8.35 | 4.83, 5.72 | 5.44, 8.02 | 4.93, 6.84 | 4.98, 6.19 | 3.88, 4.55 | 3.92, 4.55 |
| next order to pack, alone, 10 per second | 7.12, 7.63 | 7.71, 8.78 | 7.79, 8.95 | 8.52, 12 | 7.56, 8.18 | 7.94, 9.69 | 3.31, 4.20 | 3.51, 4.37 |
| checkout, alone, 10 per second, young shop | 17, 20 | 19, 23 | 17, 20 | 19, 26 | 17, 20 | 18, 22 | 3.73, 4.12 | 3.80, 4.51 |
| customers with their latest orders, alone, 10 per second | 11, 14 | 11, 15 | 8.86, 11 | 9.22, 13 | 7.94, 10 | 7.94, 9.50 | 6.71, 8.78 | 6.84, 7.94 |
| next order to pack, alone, 10 per second, young shop | 7.26, 7.71 | 7.63, 8.27 | 7.71, 8.18 | 8.27, 11 | 7.63, 8.43 | 7.63, 8.18 | 3.24, 4.29 | 3.34, 3.96 |
| checkout, alone, 10 per second | 17, 20 | 18, 22 | 18, 21 | 19, 24 | 17, 21 | 17, 20 | 3.69, 4.16 | 3.92, 4.46 |
| category, alone, 10 per second, young shop | 3.84, 4.29 | 4.20, 5.55 | 3.31, 3.84 | 3.62, 5.55 | 3.00, 3.51 | 3.24, 4.00 | 2.41, 2.79 | 2.48, 2.74 |
| add to cart, alone, 10 per second, young shop | 7.34, 8.69 | 7.71, 8.60 | 6.91, 8.52 | 7.26, 10 | 6.98, 9.79 | 6.71, 8.18 | 4.60, 5.13 | 4.69, 5.03 |

Maximum throughput: answers per second, and what limited it

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, maximum, 1 ms to the database | 1608, connections | 1402, connections | 1503, app | 1179, app | 1786, connections | 1847, app | 3435, database | 3474, database |
| whole traffic, maximum, 5 ms to the database | 523, connections | 514, connections | 850, connections | 790, connections | 854, connections | 879, connections | 1399, connections | 1394, connections |
| next order to pack, alone, maximum, 1 ms to the database | 1568, connections | 1301, app | 1251, app | 949, app | 1483, connections | 1440, connections | 3989, connections | 3909, connections |
| all orders, alone, maximum, 1 ms to the database | 2442, connections | 1634, app | 1459, app | 1100, app | 2006, app | 1964, app | 3782, connections | 3646, connections |
| product page, alone, maximum, 1 ms to the database | 2571, connections | 2180, app | 2266, app | 1712, app | 2806, app | 2853, app | 6115, database | 6042, database |
| customers with their latest orders, alone, maximum, 1 ms to the database | 214, app | 189, app | 467, app | 379, app | 628, database | 733, database | 793, database | 735, database |
| add to cart, alone, maximum, 1 ms to the database | 1611, connections | 1340, app | 1255, app | 1009, app | 1531, app | 1558, app | 2668, connections | 2624, connections |
| category, alone, maximum, 1 ms to the database | 1784, database | 1624, connections | 1499, database | 1216, app | 1463, database | 1597, database | 3971, database | 3910, database |
| customers with what they spent, alone, maximum, 1 ms to the database | 789, database | 754, database | 710, database | 611, app | 790, database | 822, database | 890, database | 877, database |
| my orders, alone, maximum, 1 ms to the database | 1454, connections | 1115, app | 1160, app | 930, app | 1341, app | 1452, app | 2840, database | 2744, database |
| order by tracking number, alone, maximum, 1 ms to the database | 4059, connections | 2996, app | 2845, app | 2016, app | 3472, app | 3356, app | 4265, connections | 4235, connections |
| checkout, alone, maximum, 1 ms to the database | 590, connections | 493, connections | 468, app | 391, app | 528, connections | 557, connections | 2899, database | 2879, database |

CPU time of the server in ms for each request

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, maximum, 1 ms to the database | 0.46 | 0.65 | 0.66 | 0.85 | 0.52 | 0.52 | 0.12 | 0.16 |
| whole traffic, maximum, 5 ms to the database | 0.56 | 0.69 | 0.73 | 0.87 | 0.61 | 0.56 | 0.14 | 0.18 |
| next order to pack, alone, maximum, 1 ms to the database | 0.49 | 0.74 | 0.77 | 1.05 | 0.58 | 0.63 | 0.09 | 0.14 |
| all orders, alone, maximum, 1 ms to the database | 0.37 | 0.61 | 0.69 | 0.91 | 0.50 | 0.51 | 0.15 | 0.21 |
| product page, alone, maximum, 1 ms to the database | 0.30 | 0.45 | 0.44 | 0.58 | 0.36 | 0.35 | 0.09 | 0.13 |
| customers with their latest orders, alone, maximum, 1 ms to the database | 4.57 | 5.19 | 2.12 | 2.62 | 1.25 | 1.18 | 0.58 | 0.66 |
| add to cart, alone, maximum, 1 ms to the database | 0.47 | 0.73 | 0.80 | 0.99 | 0.65 | 0.63 | 0.12 | 0.17 |
| category, alone, maximum, 1 ms to the database | 0.34 | 0.52 | 0.61 | 0.81 | 0.53 | 0.52 | 0.09 | 0.12 |
| customers with what they spent, alone, maximum, 1 ms to the database | 0.60 | 0.84 | 1.24 | 1.61 | 0.83 | 0.85 | 0.28 | 0.37 |
| my orders, alone, maximum, 1 ms to the database | 0.54 | 0.88 | 0.86 | 1.07 | 0.74 | 0.69 | 0.15 | 0.21 |
| order by tracking number, alone, maximum, 1 ms to the database | 0.21 | 0.33 | 0.35 | 0.50 | 0.28 | 0.30 | 0.09 | 0.13 |
| checkout, alone, maximum, 1 ms to the database | 1.23 | 1.90 | 2.06 | 2.52 | 1.70 | 1.62 | 0.10 | 0.16 |
| product page, alone, 10 per second, young shop | 0.94 | 1.18 | 1.38 | 1.65 | 1.18 | 1.98 | 0.45 | 0.44 |
| order by tracking number, alone, 10 per second, young shop | 0.76 | 1.14 | 1.09 | 2.33 | 1.05 | 1.70 | 0.50 | 0.45 |
| all orders, alone, 10 per second | 1.08 | 1.39 | 2.19 | 2.40 | 1.31 | 1.97 | 0.65 | 0.55 |
| order by tracking number, alone, 10 per second | 0.80 | 1.15 | 1.17 | 1.42 | 1.26 | 0.98 | 0.43 | 0.47 |
| category, alone, 10 per second | 1.03 | 1.13 | 1.46 | 1.94 | 1.30 | 2.18 | 0.45 | 0.41 |
| my orders, alone, 10 per second, young shop | 1.32 | 1.52 | 1.76 | 2.12 | 1.79 | 1.64 | 0.54 | 0.51 |
| all orders, alone, 10 per second, young shop | 1.13 | 1.35 | 1.80 | 2.17 | 1.39 | 1.27 | 0.56 | 0.57 |
| add to cart, alone, 10 per second | 1.30 | 1.43 | 2.01 | 3.52 | 1.64 | 1.71 | 0.49 | 0.52 |
| product page, alone, 10 per second | 0.93 | 1.01 | 1.29 | 1.90 | 1.19 | 1.32 | 0.50 | 0.42 |
| customers with what they spent, alone, 10 per second | 1.40 | 1.62 | 2.48 | 2.90 | 1.86 | 2.25 | 0.70 | 0.69 |
| customers with what they spent, alone, 10 per second, young shop | 1.37 | 2.65 | 2.92 | 3.20 | 1.85 | 2.22 | 0.80 | 0.77 |
| customers with their latest orders, alone, 10 per second, young shop | 2.46 | 2.98 | 3.45 | 3.41 | 2.34 | 2.07 | 1.16 | 0.89 |
| my orders, alone, 10 per second | 1.42 | 1.72 | 1.88 | 2.37 | 2.00 | 1.59 | 0.55 | 0.56 |
| next order to pack, alone, 10 per second | 1.28 | 1.65 | 2.20 | 3.62 | 1.62 | 1.99 | 0.45 | 0.54 |
| checkout, alone, 10 per second, young shop | 2.21 | 3.62 | 3.87 | 5.60 | 3.44 | 3.54 | 0.45 | 0.48 |
| customers with their latest orders, alone, 10 per second | 5.33 | 5.22 | 3.80 | 3.59 | 2.33 | 1.97 | 1.10 | 1.01 |
| next order to pack, alone, 10 per second, young shop | 1.36 | 1.73 | 1.80 | 2.72 | 1.74 | 1.44 | 0.42 | 0.46 |
| checkout, alone, 10 per second | 2.29 | 3.02 | 4.06 | 4.76 | 3.42 | 3.07 | 0.44 | 0.49 |
| category, alone, 10 per second, young shop | 1.02 | 1.34 | 1.54 | 1.80 | 1.24 | 1.14 | 0.45 | 0.39 |
| add to cart, alone, 10 per second, young shop | 1.35 | 1.48 | 1.88 | 2.34 | 2.07 | 1.38 | 0.49 | 0.52 |

Pauses per minute, and their median length in ms. A pause is a period in which answers took over 30 ms longer than the median of the same request

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, maximum, 1 ms to the database | 0.0 | 45.0, 78 | 40.0, 108 | 90.0, 159 | 45.0, 86 | 10.0, 163 | 0.0 | 0.0 |
| whole traffic, maximum, 5 ms to the database | 0.0 | 10.0, 154 | 85.0, 143 | 95.0, 214 | 65.0, 144 | 65.0, 144 | 0.0 | 0.0 |
| whole traffic, 100 per second | 0.0 | 0.0 | 0.0 | 3.0, 43 | 0.0 | 0.0 | 0.0 | 0.0 |
| whole traffic, 200 per second | 0.0 | 2.0, 40 | 1.0, 83 | 8.0, 57 | 0.0 | 1.0, 37 | 0.0 | 0.0 |
| whole traffic, 400 per second | 0.0 | 9.0, 54 | 1.0, 52 | 25.0, 93 | 0.0 | 3.0, 47 | 0.0 | 0.0 |
| whole traffic, 80% of its maximum | 23.0, 66 | 59.0, 112 | 32.0, 88 | 7.0, 474 (0.50% failed) | 20.0, 106 | the tool failed | 15.0, 40 | 8.0, 40 |

Faster options: response time in ms, median and 95th percentile, without the option → with it

|  | Prisma 7 7.10.1, Bun, relationJoins | Prisma 7 7.10.1, Node, relationJoins | Prisma 8 8.0.1 (latest), Bun, prepared queries | Prisma 8 8.0.1 (latest), Node, prepared queries | pg 8.23.1, Bun, named statements | pg 8.23.1, Node, named statements |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| checkout, alone, 10 per second | 17, 20 → 15, 18 | 18, 22 → 16, 20 | 18, 21 → 17, 21 | 19, 24 → 18, 24 | 3.69, 4.16 → 3.24, 3.58 | 3.92, 4.46 → 3.41, 3.77 |
| all orders, alone, 10 per second, young shop | 5.03, 5.34 → left out on purpose | 5.28, 5.95 → left out on purpose | 4.46, 4.88 → 3.77, 4.60 | 4.74, 6.32 → 4.00, 7.26 | 3.55, 3.84 → 3.18, 3.92 | 3.58, 3.92 → 3.31, 4.16 |
| customers with what they spent, alone, 10 per second, young shop | 5.61, 6.13 → left out on purpose | 6.13, 8.60 → left out on purpose | 5.61, 6.13 → 4.98, 6.64 | 6.07, 9.22 → 4.98, 7.12 | 4.16, 5.84 → 3.84, 4.42 | 4.37, 5.84 → 4.04, 4.83 |
| my orders, alone, 10 per second, young shop | 6.26, 6.91 → 4.04, 5.08 | 6.58, 7.87 → 4.24, 5.84 | 4.64, 5.61 → 3.77, 4.64 | 4.74, 7.56 → 3.96, 5.95 | 3.66, 4.60 → 3.21, 3.58 | 3.69, 4.24 → 3.34, 3.84 |
| customers with their latest orders, alone, 10 per second, young shop | 6.38, 8.10 → 5.89, 7.19 | 6.71, 8.43 → 6.19, 8.43 | 6.45, 7.63 → 5.72, 7.63 | 6.64, 8.86 → 5.78, 7.79 | 4.51, 6.19 → 4.20, 5.72 | 4.42, 4.88 → 4.12, 4.60 |
| checkout, alone, 10 per second, young shop | 17, 20 → 15, 18 | 19, 23 → 16, 20 | 17, 20 → 17, 20 | 19, 26 → 18, 23 | 3.73, 4.12 → 3.24, 3.62 | 3.80, 4.51 → 3.41, 3.92 |
| my orders, alone, 10 per second | 6.51, 7.71 → 4.74, 7.87 | 6.91, 8.35 → 4.88, 7.79 | 4.83, 5.72 → 4.42, 5.95 | 5.44, 8.02 → 4.37, 5.89 | 3.88, 4.55 → 3.62, 4.24 | 3.92, 4.55 → 3.77, 4.55 |
| customers with their latest orders, alone, 10 per second | 11, 14 → 12, 13 | 11, 15 → 12, 16 | 8.86, 11 → 8.52, 11 | 9.22, 13 → 8.10, 9.89 | 6.71, 8.78 → 6.19, 6.98 | 6.84, 7.94 → 6.38, 6.98 |
| product page, alone, 10 per second | 3.77, 4.46 → 2.82, 3.66 | 3.96, 4.69 → 3.00, 3.92 | 3.09, 3.62 → 2.56, 3.58 | 3.48, 5.23 → 2.56, 3.28 | 2.36, 3.58 → 2.16, 2.71 | 2.38, 2.91 → 2.25, 2.77 |
| add to cart, alone, 10 per second, young shop | 7.34, 8.69 → 6.13, 6.58 | 7.71, 8.60 → 6.45, 7.05 | 6.91, 8.52 → 6.13, 7.71 | 7.26, 10 → 6.71, 8.78 | 4.60, 5.13 → 4.29, 4.93 | 4.69, 5.03 → 4.37, 4.74 |
| category, alone, 10 per second | 3.80, 4.12 → 2.79, 3.18 | 4.08, 4.78 → 3.03, 3.51 | 3.44, 4.04 → 3.06, 4.46 | 3.73, 5.50 → 3.41, 5.72 | 2.61, 3.09 → 2.50, 2.91 | 2.69, 3.06 → 2.66, 3.84 |
| all orders, alone, 10 per second | 4.93, 5.55 → left out on purpose | 5.34, 5.84 → left out on purpose | 4.46, 5.08 → 3.92, 5.34 | 4.93, 7.34 → 4.00, 5.44 | 3.51, 4.74 → 3.12, 3.48 | 3.62, 3.96 → 3.34, 4.29 |
| order by tracking number, alone, 10 per second, young shop | 3.38, 3.73 → left out on purpose | 3.84, 4.60 → left out on purpose | 3.73, 4.16 → 3.28, 3.66 | 4.12, 6.58 → 3.44, 4.24 | 3.15, 4.74 → 2.94, 3.28 | 3.18, 3.55 → 3.12, 3.66 |
| add to cart, alone, 10 per second | 7.34, 7.87 → 6.32, 7.41 | 7.71, 8.35 → 6.51, 7.05 | 6.98, 8.60 → 6.19, 7.79 | 7.87, 12 → 6.64, 8.78 | 4.55, 4.98 → 4.29, 4.93 | 4.78, 5.28 → 4.33, 4.83 |
| customers with what they spent, alone, 10 per second | 8.02, 8.60 → left out on purpose | 8.35, 9.04 → left out on purpose | 7.71, 8.86 → 7.05, 9.79 | 8.02, 10 → 6.91, 8.52 | 6.38, 8.35 → 6.01, 8.10 | 6.38, 7.12 → 6.01, 6.71 |
| order by tracking number, alone, 10 per second | 3.51, 3.80 → left out on purpose | 3.88, 4.16 → left out on purpose | 3.77, 4.60 → 3.28, 3.92 | 4.08, 4.98 → 3.58, 5.18 | 3.12, 3.92 → 2.94, 3.21 | 3.24, 3.58 → 3.15, 3.88 |
| category, alone, 10 per second, young shop | 3.84, 4.29 → 2.69, 3.15 | 4.20, 5.55 → 2.97, 4.29 | 3.31, 3.84 → 2.58, 3.34 | 3.62, 5.55 → 2.88, 5.84 | 2.41, 2.79 → 2.07, 2.38 | 2.48, 2.74 → 2.20, 2.56 |
| product page, alone, 10 per second, young shop | 3.58, 4.00 → 2.63, 3.00 | 3.96, 4.98 → 2.82, 3.34 | 3.00, 3.44 → 2.34, 2.79 | 3.24, 4.74 → 2.46, 2.85 | 2.20, 2.53 → 1.99, 2.27 | 2.25, 2.61 → 2.09, 2.46 |
| next order to pack, alone, 10 per second, young shop | 7.26, 7.71 → left out on purpose | 7.63, 8.27 → left out on purpose | 7.71, 8.18 → 11, 15 | 8.27, 11 → 11, 16 | 3.24, 4.29 → 3.03, 3.31 | 3.34, 3.96 → 3.18, 3.58 |
| next order to pack, alone, 10 per second | 7.12, 7.63 → left out on purpose | 7.71, 8.78 → left out on purpose | 7.79, 8.95 → 43, 56 | 8.52, 12 → 41, 48 | 3.31, 4.20 → 3.06, 3.28 | 3.51, 4.37 → 3.15, 3.48 |

Faster options: maximum throughput in answers per second, and what limited it, without the option → with it

|  | Prisma 7 7.10.1, Bun, relationJoins | Prisma 7 7.10.1, Node, relationJoins | Prisma 8 8.0.1 (latest), Bun, prepared queries | Prisma 8 8.0.1 (latest), Node, prepared queries | pg 8.23.1, Bun, named statements | pg 8.23.1, Node, named statements |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, maximum, 1 ms to the database | 1608, connections → 1839, database | 1402, connections → 1740, database | 1503, app → 2098, connections | 1179, app → 1686, connections | 3435, database → 4155, connections | 3474, database → 3920, connections |
| whole traffic, maximum, 5 ms to the database | 523, connections → 874, connections | 514, connections → 853, connections | 850, connections → 885, connections | 790, connections → 854, connections | 1399, connections → 1432, connections | 1394, connections → 1403, connections |
| order by tracking number, alone, maximum, 1 ms to the database | 4059, connections → left out on purpose | 2996, app → left out on purpose | 2845, app → 4065, connections | 2016, app → 3218, app | 4265, connections → 4422, connections | 4235, connections → 4402, connections |
| my orders, alone, maximum, 1 ms to the database | 1454, connections → 1241, database | 1115, app → 1213, database | 1160, app → 1913, app | 930, app → 1527, app | 2840, database → 2997, connections | 2744, database → 3089, connections |
| category, alone, maximum, 1 ms to the database | 1784, database → 1869, database | 1624, connections → 1773, database | 1499, database → 1690, database | 1216, app → 1564, database | 3971, database → 4482, database | 3910, database → 4503, database |
| checkout, alone, maximum, 1 ms to the database | 590, connections → 677, connections | 493, connections → 562, connections | 468, app → 505, app | 391, app → 435, app | 2899, database → 3878, connections | 2879, database → 3918, connections |
| customers with their latest orders, alone, maximum, 1 ms to the database | 214, app → 265, database | 189, app → 255, database | 467, app → 550, app | 379, app → 436, app | 793, database → 809, database | 735, database → 802, database |
| add to cart, alone, maximum, 1 ms to the database | 1611, connections → 1980, connections | 1340, app → 1693, app | 1255, app → 1793, connections | 1009, app → 1488, app | 2668, connections → 2903, connections | 2624, connections → 2858, connections |
| all orders, alone, maximum, 1 ms to the database | 2442, connections → left out on purpose | 1634, app → left out on purpose | 1459, app → 2134, app | 1100, app → 1701, app | 3782, connections → 4095, connections | 3646, connections → 3938, connections |
| product page, alone, maximum, 1 ms to the database | 2571, connections → 3541, database | 2180, app → 3583, database | 2266, app → 4680, app | 1712, app → 3370, app | 6115, database → 7569, connections | 6042, database → 7350, connections |
| customers with what they spent, alone, maximum, 1 ms to the database | 789, database → left out on purpose | 754, database → left out on purpose | 710, database → 832, database | 611, app → 765, database | 890, database → 943, database | 877, database → 891, database |
| next order to pack, alone, maximum, 1 ms to the database | 1568, connections → left out on purpose | 1301, app → left out on purpose | 1251, app → 59, database | 949, app → 61, database | 3989, connections → 4251, connections | 3909, connections → 4224, connections |

Faster options: CPU time of the server in ms for each request, without the option → with it

|  | Prisma 7 7.10.1, Bun, relationJoins | Prisma 7 7.10.1, Node, relationJoins | Prisma 8 8.0.1 (latest), Bun, prepared queries | Prisma 8 8.0.1 (latest), Node, prepared queries | pg 8.23.1, Bun, named statements | pg 8.23.1, Node, named statements |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| whole traffic, maximum, 1 ms to the database | 0.46 → 0.30 | 0.65 → 0.43 | 0.66 → 0.42 | 0.85 → 0.56 | 0.12 → 0.12 | 0.16 → 0.17 |
| whole traffic, maximum, 5 ms to the database | 0.56 → 0.35 | 0.69 → 0.48 | 0.73 → 0.47 | 0.87 → 0.57 | 0.14 → 0.15 | 0.18 → 0.20 |
| order by tracking number, alone, maximum, 1 ms to the database | 0.21 → left out on purpose | 0.33 → left out on purpose | 0.35 → 0.22 | 0.50 → 0.31 | 0.09 → 0.08 | 0.13 → 0.14 |
| my orders, alone, maximum, 1 ms to the database | 0.54 → 0.39 | 0.88 → 0.54 | 0.86 → 0.50 | 1.07 → 0.65 | 0.15 → 0.16 | 0.21 → 0.21 |
| category, alone, maximum, 1 ms to the database | 0.34 → 0.28 | 0.52 → 0.37 | 0.61 → 0.37 | 0.81 → 0.50 | 0.09 → 0.09 | 0.12 → 0.12 |
| checkout, alone, maximum, 1 ms to the database | 1.23 → 1.07 | 1.90 → 1.66 | 2.06 → 1.89 | 2.52 → 2.26 | 0.10 → 0.11 | 0.16 → 0.15 |
| customers with their latest orders, alone, maximum, 1 ms to the database | 4.57 → 0.94 | 5.19 → 1.29 | 2.12 → 1.77 | 2.62 → 2.25 | 0.58 → 0.59 | 0.66 → 0.64 |
| add to cart, alone, maximum, 1 ms to the database | 0.47 → 0.39 | 0.73 → 0.57 | 0.80 → 0.53 | 0.99 → 0.66 | 0.12 → 0.12 | 0.17 → 0.18 |
| all orders, alone, maximum, 1 ms to the database | 0.37 → left out on purpose | 0.61 → left out on purpose | 0.69 → 0.47 | 0.91 → 0.59 | 0.15 → 0.15 | 0.21 → 0.22 |
| product page, alone, maximum, 1 ms to the database | 0.30 → 0.19 | 0.45 → 0.26 | 0.44 → 0.21 | 0.58 → 0.30 | 0.09 → 0.10 | 0.13 → 0.13 |
| customers with what they spent, alone, maximum, 1 ms to the database | 0.60 → left out on purpose | 0.84 → left out on purpose | 1.24 → 0.91 | 1.61 → 1.15 | 0.28 → 0.29 | 0.37 → 0.35 |
| next order to pack, alone, maximum, 1 ms to the database | 0.49 → left out on purpose | 0.74 → left out on purpose | 0.77 → 1.31 | 1.05 → 1.13 | 0.09 → 0.09 | 0.14 → 0.14 |
| checkout, alone, 10 per second | 2.29 → 2.17 | 3.02 → 3.04 | 4.06 → 3.46 | 4.76 → 4.56 | 0.44 → 0.41 | 0.49 → 0.48 |
| all orders, alone, 10 per second, young shop | 1.13 → left out on purpose | 1.35 → left out on purpose | 1.80 → 1.42 | 2.17 → 2.33 | 0.56 → 0.60 | 0.57 → 0.57 |
| customers with what they spent, alone, 10 per second, young shop | 1.37 → left out on purpose | 2.65 → left out on purpose | 2.92 → 2.52 | 3.20 → 2.12 | 0.80 → 0.71 | 0.77 → 0.74 |
| my orders, alone, 10 per second, young shop | 1.32 → 1.01 | 1.52 → 1.22 | 1.76 → 1.15 | 2.12 → 1.55 | 0.54 → 0.52 | 0.51 → 0.54 |
| customers with their latest orders, alone, 10 per second, young shop | 2.46 → 1.64 | 2.98 → 1.98 | 3.45 → 3.08 | 3.41 → 2.92 | 1.16 → 1.12 | 0.89 → 0.95 |
| checkout, alone, 10 per second, young shop | 2.21 → 2.42 | 3.62 → 2.98 | 3.87 → 3.43 | 5.60 → 4.49 | 0.45 → 0.42 | 0.48 → 0.49 |
| my orders, alone, 10 per second | 1.42 → 1.02 | 1.72 → 1.12 | 1.88 → 1.54 | 2.37 → 1.45 | 0.55 → 0.52 | 0.56 → 0.56 |
| customers with their latest orders, alone, 10 per second | 5.33 → 1.69 | 5.22 → 2.78 | 3.80 → 3.38 | 3.59 → 2.99 | 1.10 → 1.05 | 1.01 → 1.02 |
| product page, alone, 10 per second | 0.93 → 0.80 | 1.01 → 1.05 | 1.29 → 0.98 | 1.90 → 1.03 | 0.50 → 0.50 | 0.42 → 0.46 |
| add to cart, alone, 10 per second, young shop | 1.35 → 1.04 | 1.48 → 1.28 | 1.88 → 1.48 | 2.34 → 1.98 | 0.49 → 0.56 | 0.52 → 0.54 |
| category, alone, 10 per second | 1.03 → 0.81 | 1.13 → 0.99 | 1.46 → 1.20 | 1.94 → 1.82 | 0.45 → 0.45 | 0.41 → 0.50 |
| all orders, alone, 10 per second | 1.08 → left out on purpose | 1.39 → left out on purpose | 2.19 → 1.53 | 2.40 → 1.62 | 0.65 → 0.54 | 0.55 → 0.62 |
| order by tracking number, alone, 10 per second, young shop | 0.76 → left out on purpose | 1.14 → left out on purpose | 1.09 → 0.83 | 2.33 → 0.96 | 0.50 → 0.42 | 0.45 → 0.51 |
| add to cart, alone, 10 per second | 1.30 → 1.19 | 1.43 → 1.41 | 2.01 → 1.67 | 3.52 → 1.71 | 0.49 → 0.48 | 0.52 → 0.51 |
| customers with what they spent, alone, 10 per second | 1.40 → left out on purpose | 1.62 → left out on purpose | 2.48 → 2.52 | 2.90 → 1.90 | 0.70 → 0.73 | 0.69 → 0.67 |
| order by tracking number, alone, 10 per second | 0.80 → left out on purpose | 1.15 → left out on purpose | 1.17 → 0.84 | 1.42 → 1.61 | 0.43 → 0.41 | 0.47 → 0.52 |
| category, alone, 10 per second, young shop | 1.02 → 0.84 | 1.34 → 1.19 | 1.54 → 1.05 | 1.80 → 1.86 | 0.45 → 0.41 | 0.39 → 0.46 |
| product page, alone, 10 per second, young shop | 0.94 → 0.78 | 1.18 → 0.84 | 1.38 → 1.12 | 1.65 → 0.84 | 0.45 → 0.48 | 0.44 → 0.47 |
| next order to pack, alone, 10 per second, young shop | 1.36 → left out on purpose | 1.73 → left out on purpose | 1.80 → 2.21 | 2.72 → 3.08 | 0.42 → 0.47 | 0.46 → 0.48 |
| next order to pack, alone, 10 per second | 1.28 → left out on purpose | 1.65 → left out on purpose | 2.20 → 2.65 | 3.62 → 3.31 | 0.45 → 0.40 | 0.54 → 0.46 |

Other ways of a single request: response time in ms, median and 95th percentile, the main way → this way

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| fewer calls: checkout, alone, 10 per second, young shop | 17, 20 → 14, 15 | 19, 23 → 15, 17 | 17, 20 → 12, 14 | 19, 26 → 14, 18 | 17, 20 → 12, 14 | 18, 22 → 13, 15 |  |  |
| fewer calls: checkout, alone, 10 per second | 17, 20 → 14, 15 | 18, 22 → 15, 18 | 18, 21 → 13, 14 | 19, 24 → 14, 18 | 17, 21 → 12, 14 | 17, 20 → 13, 14 |  |  |
| one statement: next order to pack, alone, 10 per second, young shop | 7.26, 7.71 → 3.58, 3.96 | 7.63, 8.27 → 3.84, 4.29 | 7.71, 8.18 → 4.16, 4.98 | 8.27, 11 → 4.69, 7.71 | 7.63, 8.43 → 4.08, 5.08 | 7.63, 8.18 → 4.37, 6.13 |  |  |
| links counted: category, alone, 10 per second | 3.80, 4.12 → 3.69, 4.08 | 4.08, 4.78 → 3.96, 4.42 | 3.44, 4.04 → 3.34, 4.55 | 3.73, 5.50 → 3.66, 5.61 | 3.31, 4.33 → 3.28, 4.60 | 3.69, 6.51 → 3.41, 4.51 |  |  |
| links counted: category, alone, 10 per second, young shop | 3.84, 4.29 → 3.80, 4.29 | 4.20, 5.55 → 4.08, 4.78 | 3.31, 3.84 → 3.34, 4.37 | 3.62, 5.55 → 3.73, 7.34 | 3.00, 3.51 → 3.12, 3.84 | 3.24, 4.00 → 3.24, 4.69 |  |  |
| one statement: next order to pack, alone, 10 per second | 7.12, 7.63 → 3.58, 3.92 | 7.71, 8.78 → 3.92, 4.98 | 7.79, 8.95 → 4.08, 4.46 | 8.52, 12 → 4.55, 5.72 | 7.56, 8.18 → 4.08, 4.83 | 7.94, 9.69 → 4.29, 5.66 |  |  |
| same steps as Prisma: checkout, alone, 10 per second, young shop |  |  |  |  |  |  | 3.73, 4.12 → 13, 16 | 3.80, 4.51 → 13, 16 |
| same steps as Prisma: checkout, alone, 10 per second |  |  |  |  |  |  | 3.69, 4.16 → 13, 16 | 3.92, 4.46 → 13, 16 |

Other ways of a single request: maximum throughput in answers per second, and what limited it, the main way → this way

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| fewer calls: checkout, alone, maximum, 1 ms to the database | 590, connections → 685, connections | 493, connections → 562, app | 468, app → 676, app | 391, app → 542, app | 528, connections → 800, connections | 557, connections → 798, connections |  |  |
| links counted: category, alone, maximum, 1 ms to the database | 1784, database → 2379, connections | 1624, connections → 1930, app | 1499, database → 1661, app | 1216, app → 1279, app | 1463, database → 2068, app | 1597, database → 2056, app |  |  |
| one statement: next order to pack, alone, maximum, 1 ms to the database | 1568, connections → 3789, connections | 1301, app → 3293, app | 1251, app → 2157, app | 949, app → 1642, app | 1483, connections → 3063, app | 1440, connections → 2900, app |  |  |
| same steps as Prisma: checkout, alone, maximum, 1 ms to the database |  |  |  |  |  |  | 2899, database → 830, connections | 2879, database → 829, connections |

Other ways of a single request: CPU time of the server in ms for each request, the main way → this way

|  | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node | pg 8.23.1, Bun | pg 8.23.1, Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| fewer calls: checkout, alone, maximum, 1 ms to the database | 1.23 → 1.18 | 1.90 → 1.70 | 2.06 → 1.43 | 2.52 → 1.82 | 1.70 → 1.11 | 1.62 → 1.13 |  |  |
| links counted: category, alone, maximum, 1 ms to the database | 0.34 → 0.32 | 0.52 → 0.50 | 0.61 → 0.60 | 0.81 → 0.78 | 0.53 → 0.47 | 0.52 → 0.49 |  |  |
| one statement: next order to pack, alone, maximum, 1 ms to the database | 0.49 → 0.21 | 0.74 → 0.30 | 0.77 → 0.46 | 1.05 → 0.61 | 0.58 → 0.32 | 0.63 → 0.34 |  |  |
| fewer calls: checkout, alone, 10 per second, young shop | 2.21 → 2.14 | 3.62 → 3.26 | 3.87 → 2.97 | 5.60 → 4.42 | 3.44 → 2.55 | 3.54 → 3.54 |  |  |
| fewer calls: checkout, alone, 10 per second | 2.29 → 2.26 | 3.02 → 3.74 | 4.06 → 3.04 | 4.76 → 4.52 | 3.42 → 2.84 | 3.07 → 2.60 |  |  |
| one statement: next order to pack, alone, 10 per second, young shop | 1.36 → 0.78 | 1.73 → 1.13 | 1.80 → 1.44 | 2.72 → 2.76 | 1.74 → 1.27 | 1.44 → 1.50 |  |  |
| links counted: category, alone, 10 per second | 1.03 → 0.98 | 1.13 → 1.24 | 1.46 → 1.69 | 1.94 → 2.01 | 1.30 → 1.34 | 2.18 → 1.30 |  |  |
| links counted: category, alone, 10 per second, young shop | 1.02 → 1.09 | 1.34 → 1.21 | 1.54 → 1.83 | 1.80 → 2.73 | 1.24 → 1.30 | 1.14 → 1.53 |  |  |
| one statement: next order to pack, alone, 10 per second | 1.28 → 0.77 | 1.65 → 0.99 | 2.20 → 1.38 | 3.62 → 1.79 | 1.62 → 1.34 | 1.99 → 1.32 |  |  |
| same steps as Prisma: checkout, alone, maximum, 1 ms to the database |  |  |  |  |  |  | 0.10 → 0.30 | 0.16 → 0.37 |
| same steps as Prisma: checkout, alone, 10 per second, young shop |  |  |  |  |  |  | 0.45 → 0.78 | 0.48 → 0.87 |
| same steps as Prisma: checkout, alone, 10 per second |  |  |  |  |  |  | 0.44 → 0.81 | 0.49 → 0.87 |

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
| checkout, 1 item | 5 → 2, 165 bytes | 5 → 2, 165 bytes | 5 → 2, 165 bytes | 5 → 2, 164 bytes | 7 → 8, 310 bytes | 7 → 8, 310 bytes | 7 → 6, 348 bytes | 7 → 6, 348 bytes | 6 → 3, 305 bytes | 6 → 3, 305 bytes | 6 → 3, 305 bytes | 6 → 3, 305 bytes | 6 → 3, 303 bytes | 6 → 3, 305 bytes |
| checkout, 2 items | 8 → 2, 165 bytes | 8 → 2, 165 bytes | 8 → 2, 165 bytes | 8 → 2, 165 bytes | 11 → 10, 356 bytes | 11 → 10, 357 bytes | 11 → 6, 429 bytes | 11 → 6, 429 bytes | 10 → 3, 396 bytes | 10 → 3, 396 bytes | 10 → 3, 396 bytes | 10 → 3, 396 bytes | 10 → 3, 396 bytes | 10 → 3, 396 bytes |
| checkout, 3 items | 11 → 2, 164 bytes | 11 → 2, 164 bytes | 11 → 2, 164 bytes | 11 → 2, 164 bytes | 15 → 13, 417 bytes | 15 → 13, 417 bytes | 15 → 7, 523 bytes | 15 → 7, 523 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes |
| checkout, 4 items | 14 → 2, 165 bytes | 14 → 2, 165 bytes | 14 → 2, 165 bytes | 14 → 2, 165 bytes | 19 → 16, 483 bytes | 19 → 16, 483 bytes | 19 → 8, 623 bytes | 19 → 8, 623 bytes | 18 → 3, 574 bytes | 18 → 3, 574 bytes | 18 → 3, 573 bytes | 18 → 3, 574 bytes | 18 → 3, 574 bytes | 18 → 3, 573 bytes |
| checkout, 5 items | 17 → 2, 165 bytes | 17 → 2, 165 bytes | 17 → 2, 165 bytes | 17 → 2, 165 bytes | 23 → 19, 546 bytes | 23 → 19, 547 bytes | 23 → 9, 721 bytes | 23 → 9, 721 bytes | 22 → 3, 664 bytes | 22 → 3, 664 bytes | 22 → 3, 664 bytes | 22 → 3, 664 bytes | 22 → 3, 664 bytes | 22 → 3, 663 bytes |
| checkout, same steps as Prisma, 1 item | 6 → 3, 214 bytes |  |  | 6 → 3, 214 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 2 items | 10 → 4, 260 bytes |  |  | 10 → 4, 260 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 3 items | 14 → 5, 306 bytes |  |  | 14 → 5, 306 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 4 items | 18 → 6, 353 bytes |  |  | 18 → 6, 353 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 5 items | 22 → 7, 399 bytes |  |  | 22 → 7, 399 bytes |  |  |  |  |  |  |  |  |  |  |
| customers with their latest orders | 2551 → 51, 25098 bytes | 2551 → 51, 25098 bytes | 2551 → 51, 25098 bytes | 2551 → 51, 25098 bytes | 2551 → 2551, 234886 bytes | 2551 → 2551, 234886 bytes | 2551 → 51, 26403 bytes | 2551 → 51, 26403 bytes | 2551 → 51, 26808 bytes | 2551 → 51, 26808 bytes | 2551 → 51, 26808 bytes | 2551 → 51, 26808 bytes | 2551 → 51, 26808 bytes | 2551 → 51, 26808 bytes |
| customers with what they spent | 2551 → 51, 8364 bytes | 2551 → 51, 8364 bytes | 2551 → 51, 8364 bytes | 2551 → 51, 8364 bytes | 2551 → 96, 7989 bytes | 2551 → 96, 7989 bytes | 2551 → 96, 7989 bytes | 2551 → 96, 7989 bytes | 5051 → 51, 9769 bytes | 5051 → 51, 9769 bytes | 5051 → 51, 9769 bytes | 5051 → 51, 9769 bytes | 5051 → 51, 9769 bytes | 5051 → 51, 9769 bytes |
| next order to pack | 3 → 2, 174 bytes | 3 → 2, 174 bytes | 3 → 2, 174 bytes | 3 → 2, 174 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes | 400015 → 3, 191 bytes | 400015 → 3, 191 bytes | 3 → 3, 191 bytes | 3 → 3, 191 bytes |
| all orders | 41 → 21, 2966 bytes | 41 → 21, 2966 bytes | 41 → 21, 2966 bytes | 41 → 21, 2966 bytes | 43 → 41, 2802 bytes | 43 → 41, 2802 bytes | 43 → 41, 2802 bytes | 43 → 41, 2802 bytes | 41 → 21, 3006 bytes | 41 → 21, 3006 bytes | 41 → 21, 3006 bytes | 41 → 21, 3006 bytes | 41 → 21, 3006 bytes | 41 → 21, 3006 bytes |
| order by tracking number | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes | 2 → 2, 192 bytes |
| product page, young shop | 12 → 1, 2713 bytes | 12 → 1, 2713 bytes | 12 → 1, 2713 bytes | 12 → 1, 2713 bytes | 12 → 8, 2360 bytes | 12 → 8, 2360 bytes | 12 → 1, 2796 bytes | 12 → 1, 2796 bytes | 12 → 1, 2831 bytes | 12 → 1, 2831 bytes | 12 → 1, 2831 bytes | 12 → 1, 2831 bytes | 12 → 1, 2831 bytes | 12 → 1, 2831 bytes |
| category, young shop | 179 → 1, 3598 bytes | 179 → 1, 3598 bytes | 179 → 1, 3598 bytes | 179 → 1, 3598 bytes | 1854 → 41, 2776 bytes | 1854 → 41, 2776 bytes | 1978 → 21, 2736 bytes | 1978 → 21, 2736 bytes | 2018 → 21, 2776 bytes | 2018 → 21, 2776 bytes | 1979 → 21, 2776 bytes | 1979 → 21, 2776 bytes | 2018 → 21, 2776 bytes | 2018 → 21, 2776 bytes |
| add to cart, not yet in it, young shop | 6 → 3, 246 bytes | 6 → 3, 246 bytes | 6 → 3, 246 bytes | 6 → 3, 246 bytes | 6 → 7, 264 bytes | 6 → 7, 264 bytes | 6 → 5, 284 bytes | 6 → 5, 284 bytes | 6 → 4, 264 bytes | 6 → 4, 264 bytes | 6 → 4, 264 bytes | 6 → 4, 264 bytes | 6 → 4, 264 bytes | 6 → 4, 264 bytes |
| add to cart, already in it, young shop | 4 → 2, 170 bytes | 4 → 2, 170 bytes | 4 → 2, 170 bytes | 4 → 2, 170 bytes | 4 → 5, 200 bytes | 4 → 5, 200 bytes | 4 → 4, 210 bytes | 4 → 4, 210 bytes | 5 → 3, 186 bytes | 5 → 3, 186 bytes | 5 → 3, 186 bytes | 5 → 3, 186 bytes | 5 → 3, 186 bytes | 5 → 3, 186 bytes |
| my orders, young shop | 93 → 11, 4424 bytes | 93 → 11, 4424 bytes | 93 → 11, 4424 bytes | 93 → 11, 4424 bytes | 93 → 82, 3575 bytes | 93 → 82, 3575 bytes | 103 → 12, 4202 bytes | 103 → 12, 4202 bytes | 93 → 12, 4447 bytes | 93 → 12, 4447 bytes | 93 → 12, 4447 bytes | 93 → 12, 4447 bytes | 93 → 12, 4447 bytes | 93 → 12, 4447 bytes |
| checkout, 1 item, young shop | 5 → 2, 163 bytes | 5 → 2, 163 bytes | 5 → 2, 163 bytes | 5 → 2, 163 bytes | 7 → 8, 303 bytes | 7 → 8, 302 bytes | 7 → 6, 342 bytes | 7 → 6, 341 bytes | 6 → 3, 302 bytes | 6 → 3, 302 bytes | 6 → 3, 302 bytes | 6 → 3, 302 bytes | 6 → 3, 302 bytes | 6 → 3, 302 bytes |
| checkout, 2 items, young shop | 8 → 2, 163 bytes | 8 → 2, 163 bytes | 8 → 2, 163 bytes | 8 → 2, 163 bytes | 11 → 10, 348 bytes | 11 → 10, 348 bytes | 11 → 6, 422 bytes | 11 → 6, 422 bytes | 10 → 3, 392 bytes | 10 → 3, 392 bytes | 10 → 3, 392 bytes | 10 → 3, 392 bytes | 10 → 3, 392 bytes | 10 → 3, 392 bytes |
| checkout, 3 items, young shop | 11 → 2, 163 bytes | 11 → 2, 163 bytes | 11 → 2, 162 bytes | 11 → 2, 163 bytes | 15 → 13, 410 bytes | 15 → 13, 410 bytes | 15 → 7, 519 bytes | 15 → 7, 519 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes | 14 → 3, 482 bytes |
| checkout, 4 items, young shop | 14 → 2, 164 bytes | 14 → 2, 164 bytes | 14 → 2, 164 bytes | 14 → 2, 164 bytes | 19 → 16, 473 bytes | 19 → 16, 473 bytes | 19 → 8, 617 bytes | 19 → 8, 617 bytes | 18 → 3, 573 bytes | 18 → 3, 573 bytes | 18 → 3, 573 bytes | 18 → 3, 573 bytes | 18 → 3, 573 bytes | 18 → 3, 573 bytes |
| checkout, 5 items, young shop | 17 → 2, 164 bytes | 17 → 2, 163 bytes | 17 → 2, 164 bytes | 17 → 2, 164 bytes | 23 → 19, 535 bytes | 23 → 19, 534 bytes | 23 → 9, 714 bytes | 23 → 9, 714 bytes | 22 → 3, 663 bytes | 22 → 3, 662 bytes | 22 → 3, 663 bytes | 22 → 3, 663 bytes | 22 → 3, 663 bytes | 22 → 3, 663 bytes |
| checkout, same steps as Prisma, 1 item, young shop | 6 → 3, 211 bytes |  |  | 6 → 3, 211 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 2 items, young shop | 10 → 4, 251 bytes |  |  | 10 → 4, 250 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 3 items, young shop | 14 → 5, 295 bytes |  |  | 14 → 5, 295 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 4 items, young shop | 18 → 6, 338 bytes |  |  | 18 → 6, 338 bytes |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, 5 items, young shop | 22 → 7, 386 bytes |  |  | 22 → 7, 386 bytes |  |  |  |  |  |  |  |  |  |  |
| customers with their latest orders, young shop | 551 → 51, 23673 bytes | 551 → 51, 23673 bytes | 551 → 51, 23673 bytes | 551 → 51, 23673 bytes | 551 → 551, 52359 bytes | 551 → 551, 52359 bytes | 551 → 51, 24843 bytes | 551 → 51, 24843 bytes | 551 → 51, 25203 bytes | 551 → 51, 25203 bytes | 551 → 51, 25203 bytes | 551 → 51, 25203 bytes | 551 → 51, 25203 bytes | 551 → 51, 25203 bytes |
| customers with what they spent, young shop | 551 → 51, 8285 bytes | 551 → 51, 8285 bytes | 551 → 51, 8285 bytes | 551 → 51, 8285 bytes | 551 → 96, 7910 bytes | 551 → 96, 7910 bytes | 551 → 96, 7910 bytes | 551 → 96, 7910 bytes | 1051 → 51, 9690 bytes | 1051 → 51, 9690 bytes | 1051 → 51, 9690 bytes | 1051 → 51, 9690 bytes | 1051 → 51, 9690 bytes | 1051 → 51, 9690 bytes |
| next order to pack, young shop | 3 → 2, 173 bytes | 3 → 2, 173 bytes | 3 → 2, 173 bytes | 3 → 2, 173 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes | 40015 → 3, 189 bytes | 40015 → 3, 189 bytes | 3 → 3, 189 bytes | 3 → 3, 189 bytes |
| all orders, young shop | 41 → 21, 2938 bytes | 41 → 21, 2938 bytes | 41 → 21, 2938 bytes | 41 → 21, 2938 bytes | 43 → 41, 2773 bytes | 43 → 41, 2773 bytes | 43 → 41, 2773 bytes | 43 → 41, 2773 bytes | 41 → 21, 2978 bytes | 41 → 21, 2978 bytes | 41 → 21, 2978 bytes | 41 → 21, 2978 bytes | 41 → 21, 2978 bytes | 41 → 21, 2978 bytes |
| order by tracking number, young shop | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes | 2 → 2, 190 bytes |
| category, links counted |  |  |  |  | 670 → 41, 2859 bytes | 670 → 41, 2859 bytes |  |  | 1359 → 21, 2819 bytes | 1359 → 21, 2819 bytes |  |  | 1359 → 21, 2819 bytes | 1359 → 21, 2819 bytes |
| checkout, fewer calls, 1 item |  |  |  |  | 8 → 5, 266 bytes | 8 → 5, 266 bytes |  |  | 8 → 3, 311 bytes | 8 → 3, 311 bytes |  |  | 8 → 3, 311 bytes | 8 → 3, 311 bytes |
| checkout, fewer calls, 2 items |  |  |  |  | 14 → 7, 317 bytes | 14 → 7, 317 bytes |  |  | 14 → 3, 403 bytes | 14 → 3, 403 bytes |  |  | 14 → 3, 403 bytes | 14 → 3, 403 bytes |
| checkout, fewer calls, 3 items |  |  |  |  | 20 → 9, 368 bytes | 20 → 9, 368 bytes |  |  | 20 → 3, 495 bytes | 20 → 3, 494 bytes |  |  | 20 → 3, 495 bytes | 20 → 3, 495 bytes |
| checkout, fewer calls, 4 items |  |  |  |  | 26 → 11, 419 bytes | 26 → 11, 420 bytes |  |  | 26 → 3, 588 bytes | 26 → 3, 588 bytes |  |  | 26 → 3, 588 bytes | 26 → 3, 588 bytes |
| checkout, fewer calls, 5 items |  |  |  |  | 32 → 13, 471 bytes | 32 → 13, 471 bytes |  |  | 32 → 3, 680 bytes | 32 → 3, 680 bytes |  |  | 32 → 3, 680 bytes | 32 → 3, 680 bytes |
| next order to pack, one statement |  |  |  |  | 3 → 2, 174 bytes | 3 → 2, 174 bytes |  |  | 3 → 2, 174 bytes | 3 → 2, 174 bytes |  |  | 3 → 2, 174 bytes | 3 → 2, 174 bytes |
| category, links counted, young shop |  |  |  |  | 854 → 41, 2776 bytes | 854 → 41, 2776 bytes |  |  | 998 → 21, 2776 bytes | 998 → 21, 2776 bytes |  |  | 998 → 21, 2776 bytes | 998 → 21, 2776 bytes |
| checkout, fewer calls, 1 item, young shop |  |  |  |  | 8 → 5, 262 bytes | 8 → 5, 262 bytes |  |  | 8 → 3, 308 bytes | 8 → 3, 308 bytes |  |  | 8 → 3, 308 bytes | 8 → 3, 308 bytes |
| checkout, fewer calls, 2 items, young shop |  |  |  |  | 14 → 7, 304 bytes | 14 → 7, 304 bytes |  |  | 14 → 3, 393 bytes | 14 → 3, 394 bytes |  |  | 14 → 3, 394 bytes | 14 → 3, 394 bytes |
| checkout, fewer calls, 3 items, young shop |  |  |  |  | 20 → 9, 351 bytes | 20 → 9, 351 bytes |  |  | 20 → 3, 484 bytes | 20 → 3, 484 bytes |  |  | 20 → 3, 484 bytes | 20 → 3, 484 bytes |
| checkout, fewer calls, 4 items, young shop |  |  |  |  | 26 → 11, 397 bytes | 26 → 11, 397 bytes |  |  | 26 → 3, 573 bytes | 26 → 3, 573 bytes |  |  | 26 → 3, 573 bytes | 26 → 3, 571 bytes |
| checkout, fewer calls, 5 items, young shop |  |  |  |  | 32 → 13, 453 bytes | 32 → 13, 453 bytes |  |  | 32 → 3, 666 bytes | 32 → 3, 667 bytes |  |  | 32 → 3, 666 bytes | 32 → 3, 667 bytes |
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
| product page | 2.47 = 1.10 + 0.39 + 0.50 + 0.47 | 2.39 = 1.11 + 0.39 + 0.42 + 0.48 | 3.81 = 2.21 + 0.42 + 0.93 + 0.24 | 4.01 = 2.23 + 0.41 + 1.01 + 0.36 | 3.02 = 1.11 + 0.37 + 1.29 + 0.24 | 3.63 = 1.12 + 0.38 + 1.90 + 0.22 | 2.94 = 1.10 + 0.37 + 1.19 + 0.28 | 3.30 = 1.14 + 0.40 + 1.32 + 0.45 |
| category | 2.63 = 1.11 + 0.57 + 0.45 + 0.49 | 2.66 = 1.10 + 0.57 + 0.41 + 0.57 | 3.74 = 2.20 + 0.97 + 1.03 - 0.46 | 4.08 = 2.20 + 1.02 + 1.13 - 0.28 | 3.37 = 1.12 + 1.38 + 1.46 - 0.58 | 3.80 = 1.10 + 1.43 + 1.94 - 0.67 | 3.32 = 1.10 + 1.48 + 1.30 - 0.56 | 4.13 = 1.12 + 1.53 + 2.18 - 0.70 |
| add to cart | 4.59 = 3.28 + 0.43 + 0.49 + 0.38 | 4.74 = 3.34 + 0.45 + 0.52 + 0.44 | 7.30 = 5.56 + 0.37 + 1.30 + 0.07 | 7.65 = 5.50 + 0.37 + 1.43 + 0.35 | 7.00 = 4.56 + 0.42 + 2.01 + 0.01 | 8.40 = 4.62 + 0.44 + 3.52 - 0.18 | 6.76 = 4.52 + 0.38 + 1.64 + 0.21 | 7.12 = 4.57 + 0.41 + 1.71 + 0.44 |
| my orders | 3.89 = 2.24 + 0.66 + 0.55 + 0.44 | 3.94 = 2.21 + 0.65 + 0.56 + 0.52 | 6.55 = 4.41 + 0.63 + 1.42 + 0.10 | 6.99 = 4.40 + 0.65 + 1.72 + 0.23 | 4.84 = 2.20 + 0.69 + 1.88 + 0.07 | 5.65 = 2.22 + 0.74 + 2.37 + 0.32 | 5.01 = 2.28 + 0.71 + 2.00 + 0.03 | 5.09 = 2.25 + 0.72 + 1.59 + 0.53 |
| checkout | 3.67 = 2.21 + 0.53 + 0.44 + 0.49 | 3.94 = 2.23 + 0.56 + 0.49 + 0.66 | 17 = 14 + 0.69 + 2.29 + 0.09 | 18 = 14 + 0.70 + 3.02 + 0.23 | 18 = 13 + 0.71 + 4.06 - 0.45 | 19 = 13 + 0.66 + 4.76 + 0.48 | 17 = 13 + 0.70 + 3.42 + 0.00 | 17 = 13 + 0.68 + 3.07 + 0.02 |
| customers with their latest orders | 6.88 = 2.24 + 3.53 + 1.10 + 0.01 | 6.86 = 2.22 + 3.39 + 1.01 + 0.24 | 12 = 3.29 + 3.92 + 5.33 - 0.88 | 12 = 3.32 + 3.96 + 5.22 - 0.67 | 9.07 = 2.21 + 3.45 + 3.80 - 0.39 | 9.77 = 2.20 + 3.64 + 3.59 + 0.33 | 8.07 = 2.20 + 3.59 + 2.33 - 0.05 | 8.08 = 2.25 + 3.49 + 1.97 + 0.37 |
| customers with what they spent | 6.53 = 2.22 + 3.26 + 0.70 + 0.36 | 6.34 = 2.23 + 3.02 + 0.69 + 0.40 | 7.81 = 3.31 + 2.92 + 1.40 + 0.17 | 8.14 = 3.30 + 2.91 + 1.62 + 0.31 | 7.73 = 2.19 + 3.18 + 2.48 - 0.12 | 8.17 = 2.19 + 3.16 + 2.90 - 0.07 | 7.06 = 2.22 + 2.97 + 1.86 + 0.01 | 8.62 = 2.28 + 3.64 + 2.25 + 0.45 |
| next order to pack | 3.41 = 2.24 + 0.27 + 0.45 + 0.45 | 3.53 = 2.24 + 0.27 + 0.54 + 0.48 | 7.11 = 5.50 + 0.26 + 1.28 + 0.06 | 7.85 = 5.53 + 0.30 + 1.65 + 0.37 | 7.81 = 5.58 + 0.27 + 2.20 - 0.24 | 9.12 = 5.60 + 0.28 + 3.62 - 0.38 | 7.49 = 5.56 + 0.27 + 1.62 + 0.04 | 8.12 = 5.69 + 0.29 + 1.99 + 0.15 |
| all orders | 3.59 = 2.23 + 0.34 + 0.65 + 0.36 | 3.62 = 2.26 + 0.34 + 0.55 + 0.46 | 4.94 = 3.33 + 0.30 + 1.08 + 0.23 | 5.36 = 3.31 + 0.30 + 1.39 + 0.35 | 4.43 = 2.26 + 0.31 + 2.19 - 0.33 | 5.08 = 2.24 + 0.32 + 2.40 + 0.12 | 4.03 = 2.20 + 0.30 + 1.31 + 0.21 | 4.68 = 2.23 + 0.32 + 1.97 + 0.16 |
| order by tracking number | 3.13 = 2.21 + 0.15 + 0.43 + 0.35 | 3.22 = 2.22 + 0.16 + 0.47 + 0.37 | 3.40 = 2.24 + 0.17 + 0.80 + 0.19 | 3.79 = 2.23 + 0.17 + 1.15 + 0.24 | 3.70 = 2.21 + 0.17 + 1.17 + 0.15 | 4.11 = 2.25 + 0.16 + 1.42 + 0.28 | 4.09 = 2.21 + 0.20 + 1.26 + 0.42 | 3.73 = 2.23 + 0.17 + 0.98 + 0.35 |
| product page, young shop | 2.21 = 1.12 + 0.22 + 0.45 + 0.42 | 2.25 = 1.10 + 0.22 + 0.44 + 0.49 | 3.59 = 2.22 + 0.23 + 0.94 + 0.19 | 3.95 = 2.21 + 0.24 + 1.18 + 0.32 | 2.94 = 1.10 + 0.24 + 1.38 + 0.22 | 3.27 = 1.10 + 0.25 + 1.65 + 0.27 | 2.80 = 1.11 + 0.24 + 1.18 + 0.27 | 3.40 = 1.11 + 0.26 + 1.98 + 0.05 |
| category, young shop | 2.44 = 1.12 + 0.43 + 0.45 + 0.44 | 2.43 = 1.11 + 0.40 + 0.39 + 0.53 | 3.87 = 2.21 + 0.77 + 1.02 - 0.12 | 4.28 = 2.24 + 0.79 + 1.34 - 0.10 | 3.35 = 1.11 + 0.92 + 1.54 - 0.22 | 3.80 = 1.10 + 0.91 + 1.80 - 0.03 | 2.97 = 1.10 + 0.84 + 1.24 - 0.21 | 3.32 = 1.13 + 0.93 + 1.14 + 0.12 |
| add to cart, young shop | 4.60 = 3.36 + 0.37 + 0.49 + 0.38 | 4.68 = 3.30 + 0.38 + 0.52 + 0.49 | 7.42 = 5.48 + 0.36 + 1.35 + 0.23 | 7.71 = 5.62 + 0.34 + 1.48 + 0.27 | 7.00 = 4.50 + 0.36 + 1.88 + 0.25 | 7.49 = 4.51 + 0.38 + 2.34 + 0.27 | 7.37 = 4.63 + 0.41 + 2.07 + 0.26 | 6.70 = 4.56 + 0.35 + 1.38 + 0.40 |
| my orders, young shop | 3.72 = 2.22 + 0.48 + 0.54 + 0.48 | 3.73 = 2.23 + 0.48 + 0.51 + 0.50 | 6.31 = 4.41 + 0.43 + 1.32 + 0.15 | 6.68 = 4.48 + 0.43 + 1.52 + 0.25 | 4.71 = 2.21 + 0.50 + 1.76 + 0.24 | 5.00 = 2.23 + 0.48 + 2.12 + 0.17 | 4.59 = 2.23 + 0.46 + 1.79 + 0.11 | 4.81 = 2.25 + 0.50 + 1.64 + 0.42 |
| checkout, young shop | 3.74 = 2.21 + 0.53 + 0.45 + 0.55 | 3.79 = 2.19 + 0.53 + 0.48 + 0.59 | 17 = 14 + 0.65 + 2.21 + 0.02 | 19 = 14 + 0.66 + 3.62 + 0.39 | 17 = 13 + 0.66 + 3.87 - 0.49 | 20 = 13 + 0.69 + 5.60 + 0.70 | 17 = 13 + 0.64 + 3.44 - 0.30 | 18 = 13 + 0.71 + 3.54 + 0.37 |
| customers with their latest orders, young shop | 4.62 = 2.25 + 1.08 + 1.16 + 0.14 | 4.37 = 2.22 + 0.99 + 0.89 + 0.28 | 6.45 = 3.31 + 0.79 + 2.46 - 0.11 | 6.93 = 3.32 + 0.81 + 2.98 - 0.18 | 6.50 = 2.18 + 1.14 + 3.45 - 0.28 | 6.86 = 2.25 + 1.17 + 3.41 + 0.03 | 5.61 = 2.23 + 1.14 + 2.34 - 0.10 | 5.95 = 2.25 + 1.22 + 2.07 + 0.41 |
| customers with what they spent, young shop | 4.25 = 2.23 + 0.87 + 0.80 + 0.35 | 4.49 = 2.25 + 0.95 + 0.77 + 0.53 | 5.59 = 3.32 + 0.68 + 1.37 + 0.23 | 6.41 = 3.29 + 0.67 + 2.65 - 0.21 | 5.50 = 2.22 + 0.96 + 2.92 - 0.59 | 6.44 = 2.28 + 0.99 + 3.20 - 0.03 | 5.12 = 2.19 + 1.00 + 1.85 + 0.08 | 5.84 = 2.23 + 1.04 + 2.22 + 0.35 |
| next order to pack, young shop | 3.26 = 2.22 + 0.24 + 0.42 + 0.38 | 3.35 = 2.22 + 0.24 + 0.46 + 0.43 | 7.15 = 5.49 + 0.25 + 1.36 + 0.05 | 7.65 = 5.54 + 0.24 + 1.73 + 0.14 | 7.55 = 5.51 + 0.25 + 1.80 + 0.00 | 8.72 = 5.56 + 0.26 + 2.72 + 0.19 | 7.55 = 5.55 + 0.25 + 1.74 + 0.00 | 7.56 = 5.59 + 0.25 + 1.44 + 0.28 |
| all orders, young shop | 3.48 = 2.21 + 0.33 + 0.56 + 0.37 | 3.55 = 2.25 + 0.33 + 0.57 + 0.40 | 4.90 = 3.33 + 0.28 + 1.13 + 0.16 | 5.29 = 3.36 + 0.29 + 1.35 + 0.30 | 4.32 = 2.20 + 0.30 + 1.80 + 0.02 | 4.79 = 2.20 + 0.30 + 2.17 + 0.13 | 4.03 = 2.23 + 0.30 + 1.39 + 0.12 | 4.22 = 2.23 + 0.30 + 1.27 + 0.42 |
| order by tracking number, young shop | 3.29 = 2.22 + 0.15 + 0.50 + 0.42 | 3.15 = 2.20 + 0.14 + 0.45 + 0.37 | 3.36 = 2.23 + 0.15 + 0.76 + 0.23 | 3.76 = 2.21 + 0.14 + 1.14 + 0.27 | 3.69 = 2.22 + 0.15 + 1.09 + 0.23 | 4.39 = 2.22 + 0.15 + 2.33 - 0.32 | 3.74 = 2.23 + 0.17 + 1.05 + 0.29 | 4.03 = 2.24 + 0.14 + 1.70 - 0.05 |

Where the time of a request alone goes with the faster options and in the other ways of a single request, in ms and in the same parts

|  | pg 8.23.1, Bun | pg 8.23.1, named statements, Bun | pg 8.23.1, named statements, Node | pg 8.23.1, Node | Prisma 7 7.10.1, Bun | Prisma 7 7.10.1, Node | Prisma 7 7.10.1, relationJoins, Bun | Prisma 7 7.10.1, relationJoins, Node | Prisma 8 8.0.1 (latest), Bun | Prisma 8 8.0.1 (latest), Node | Prisma 8 8.0.1 (latest), prepared queries, Bun | Prisma 8 8.0.1 (latest), prepared queries, Node | Prisma 8 8.1.0-dev.51 (dev), Bun | Prisma 8 8.1.0-dev.51 (dev), Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| checkout, same steps as Prisma | 13 = 11 + 0.76 + 0.81 + 0.26 |  |  | 13 = 11 + 0.77 + 0.87 + 0.34 |  |  |  |  |  |  |  |  |  |  |
| checkout, same steps as Prisma, young shop | 13 = 11 + 0.70 + 0.78 + 0.07 |  |  | 13 = 11 + 0.69 + 0.87 + 0.26 |  |  |  |  |  |  |  |  |  |  |
| product page |  | 2.24 = 1.13 + 0.27 + 0.50 + 0.35 | 2.24 = 1.11 + 0.25 + 0.46 + 0.42 |  |  |  | 2.92 = 1.12 + 0.57 + 0.80 + 0.43 | 3.06 = 1.10 + 0.54 + 1.05 + 0.37 |  |  | 2.61 = 1.12 + 0.31 + 0.98 + 0.21 | 2.58 = 1.10 + 0.25 + 1.03 + 0.20 |  |  |
| category |  | 2.48 = 1.12 + 0.59 + 0.45 + 0.32 | 2.78 = 1.15 + 0.64 + 0.50 + 0.49 |  |  |  | 2.79 = 1.13 + 1.17 + 0.81 - 0.31 | 3.03 = 1.11 + 1.19 + 0.99 - 0.26 |  |  | 3.15 = 1.10 + 1.54 + 1.20 - 0.69 | 3.67 = 1.12 + 1.57 + 1.82 - 0.84 |  |  |
| add to cart |  | 4.34 = 3.35 + 0.25 + 0.48 + 0.25 | 4.35 = 3.32 + 0.24 + 0.51 + 0.28 |  |  |  | 6.32 = 4.49 + 0.41 + 1.19 + 0.23 | 6.51 = 4.38 + 0.40 + 1.41 + 0.31 |  |  | 6.27 = 4.53 + 0.27 + 1.67 - 0.19 | 6.85 = 4.51 + 0.28 + 1.71 + 0.35 |  |  |
| my orders |  | 3.61 = 2.21 + 0.61 + 0.52 + 0.27 | 3.81 = 2.22 + 0.65 + 0.56 + 0.38 |  |  |  | 5.08 = 2.24 + 1.58 + 1.02 + 0.24 | 5.17 = 2.20 + 1.53 + 1.12 + 0.32 |  |  | 4.56 = 2.25 + 0.63 + 1.54 + 0.14 | 4.50 = 2.23 + 0.64 + 1.45 + 0.18 |  |  |
| checkout |  | 3.22 = 2.21 + 0.31 + 0.41 + 0.29 | 3.40 = 2.23 + 0.34 + 0.48 + 0.36 |  |  |  | 15 = 12 + 0.74 + 2.17 - 0.04 | 16 = 12 + 0.77 + 3.04 + 0.23 |  |  | 17 = 13 + 0.60 + 3.46 - 0.27 | 19 = 13 + 0.59 + 4.56 + 0.08 |  |  |
| customers with their latest orders |  | 6.20 = 2.23 + 3.05 + 1.05 - 0.13 | 6.27 = 2.22 + 2.99 + 1.02 + 0.03 |  |  |  | 12 = 2.24 + 8.06 + 1.69 - 0.07 | 13 = 2.24 + 8.18 + 2.78 - 0.41 |  |  | 8.90 = 2.20 + 3.76 + 3.38 - 0.44 | 8.27 = 2.22 + 3.17 + 2.99 - 0.11 |  |  |
| customers with what they spent |  | 6.18 = 2.25 + 3.03 + 0.73 + 0.17 | 5.95 = 2.21 + 2.82 + 0.67 + 0.26 |  |  |  |  |  |  |  | 7.32 = 2.19 + 3.16 + 2.52 - 0.55 | 6.85 = 2.22 + 2.76 + 1.90 - 0.03 |  |  |
| next order to pack |  | 3.02 = 2.22 + 0.14 + 0.40 + 0.25 | 3.18 = 2.21 + 0.15 + 0.46 + 0.35 |  |  |  |  |  |  |  | 42 = 5.45 + 34 + 2.65 + 0.20 | 41 = 5.51 + 32 + 3.31 - 0.21 |  |  |
| all orders |  | 3.10 = 2.22 + 0.15 + 0.54 + 0.20 | 3.42 = 2.29 + 0.19 + 0.62 + 0.31 |  |  |  |  |  |  |  | 4.03 = 2.26 + 0.18 + 1.53 + 0.07 | 4.19 = 2.25 + 0.18 + 1.62 + 0.13 |  |  |
| order by tracking number |  | 2.95 = 2.22 + 0.08 + 0.41 + 0.24 | 3.20 = 2.25 + 0.09 + 0.52 + 0.35 |  |  |  |  |  |  |  | 3.28 = 2.23 + 0.06 + 0.84 + 0.14 | 3.84 = 2.20 + 0.08 + 1.61 - 0.05 |  |  |
| product page, young shop |  | 1.96 = 1.11 + 0.12 + 0.48 + 0.25 | 2.07 = 1.13 + 0.11 + 0.47 + 0.36 |  |  |  | 2.60 = 1.13 + 0.30 + 0.78 + 0.39 | 2.79 = 1.11 + 0.32 + 0.84 + 0.53 |  |  | 2.33 = 1.09 + 0.12 + 1.12 - 0.01 | 2.43 = 1.14 + 0.12 + 0.84 + 0.33 |  |  |
| category, young shop |  | 2.08 = 1.11 + 0.23 + 0.41 + 0.33 | 2.25 = 1.13 + 0.26 + 0.46 + 0.41 |  |  |  | 2.76 = 1.12 + 0.89 + 0.84 - 0.10 | 3.07 = 1.10 + 0.86 + 1.19 - 0.08 |  |  | 2.64 = 1.10 + 0.57 + 1.05 - 0.08 | 3.19 = 1.10 + 0.57 + 1.86 - 0.33 |  |  |
| add to cart, young shop |  | 4.28 = 3.41 + 0.18 + 0.56 + 0.14 | 4.38 = 3.36 + 0.20 + 0.54 + 0.28 |  |  |  | 6.09 = 4.48 + 0.35 + 1.04 + 0.22 | 6.42 = 4.37 + 0.34 + 1.28 + 0.43 |  |  | 6.24 = 4.49 + 0.22 + 1.48 + 0.05 | 6.93 = 4.54 + 0.24 + 1.98 + 0.17 |  |  |
| my orders, young shop |  | 3.27 = 2.23 + 0.25 + 0.52 + 0.27 | 3.36 = 2.23 + 0.25 + 0.54 + 0.34 |  |  |  | 4.14 = 2.26 + 0.66 + 1.01 + 0.20 | 4.49 = 2.18 + 0.70 + 1.22 + 0.39 |  |  | 3.83 = 2.20 + 0.29 + 1.15 + 0.19 | 4.16 = 2.25 + 0.30 + 1.55 + 0.05 |  |  |
| checkout, young shop |  | 3.23 = 2.23 + 0.29 + 0.42 + 0.29 | 3.39 = 2.22 + 0.29 + 0.49 + 0.39 |  |  |  | 15 = 12 + 0.71 + 2.42 - 0.02 | 16 = 12 + 0.71 + 2.98 + 0.63 |  |  | 17 = 13 + 0.52 + 3.43 - 0.30 | 18 = 13 + 0.50 + 4.49 - 0.22 |  |  |
| customers with their latest orders, young shop |  | 4.35 = 2.25 + 0.95 + 1.12 + 0.03 | 4.10 = 2.22 + 0.83 + 0.95 + 0.11 |  |  |  | 5.90 = 2.23 + 2.11 + 1.64 - 0.09 | 6.46 = 2.19 + 2.21 + 1.98 + 0.09 |  |  | 5.85 = 2.26 + 1.02 + 3.08 - 0.51 | 5.98 = 2.20 + 0.99 + 2.92 - 0.13 |  |  |
| customers with what they spent, young shop |  | 3.81 = 2.22 + 0.70 + 0.71 + 0.18 | 4.01 = 2.23 + 0.72 + 0.74 + 0.32 |  |  |  |  |  |  |  | 5.22 = 2.25 + 0.91 + 2.52 - 0.46 | 5.14 = 2.21 + 0.80 + 2.12 + 0.01 |  |  |
| next order to pack, young shop |  | 3.01 = 2.24 + 0.12 + 0.47 + 0.17 | 3.19 = 2.25 + 0.13 + 0.48 + 0.33 |  |  |  |  |  |  |  | 12 = 5.54 + 3.82 + 2.21 + 0.00 | 12 = 5.56 + 3.34 + 3.08 - 0.33 |  |  |
| all orders, young shop |  | 3.27 = 2.22 + 0.16 + 0.60 + 0.30 | 3.35 = 2.26 + 0.16 + 0.57 + 0.36 |  |  |  |  |  |  |  | 3.89 = 2.22 + 0.17 + 1.42 + 0.08 | 4.31 = 2.26 + 0.17 + 2.33 - 0.44 |  |  |
| order by tracking number, young shop |  | 2.95 = 2.24 + 0.07 + 0.42 + 0.21 | 3.18 = 2.22 + 0.07 + 0.51 + 0.37 |  |  |  |  |  |  |  | 3.20 = 2.20 + 0.07 + 0.83 + 0.11 | 3.45 = 2.26 + 0.06 + 0.96 + 0.16 |  |  |
| category, links counted |  |  |  |  | 3.71 = 2.18 + 0.50 + 0.98 + 0.04 | 3.92 = 2.20 + 0.49 + 1.24 - 0.00 |  |  | 3.40 = 1.09 + 0.78 + 1.69 - 0.16 | 3.87 = 1.11 + 0.84 + 2.01 - 0.09 |  |  | 3.30 = 1.12 + 0.81 + 1.34 + 0.03 | 3.42 = 1.12 + 0.79 + 1.30 + 0.21 |
| checkout, fewer calls |  |  |  |  | 14 = 11 + 0.71 + 2.26 + 0.11 | 15 = 11 + 0.70 + 3.74 - 0.20 |  |  | 13 = 8.77 + 0.72 + 3.04 - 0.02 | 15 = 8.91 + 0.79 + 4.52 + 0.61 |  |  | 13 = 8.80 + 0.76 + 2.84 + 0.16 | 13 = 8.96 + 0.75 + 2.60 + 0.26 |
| next order to pack, one statement |  |  |  |  | 3.52 = 2.22 + 0.25 + 0.77 + 0.29 | 3.90 = 2.21 + 0.26 + 0.99 + 0.44 |  |  | 3.94 = 2.20 + 0.23 + 1.38 + 0.13 | 4.63 = 2.21 + 0.26 + 1.79 + 0.37 |  |  | 4.11 = 2.20 + 0.27 + 1.34 + 0.30 | 4.39 = 2.26 + 0.29 + 1.32 + 0.52 |
| category, links counted, young shop |  |  |  |  | 3.81 = 2.19 + 0.54 + 1.09 - 0.01 | 4.19 = 2.22 + 0.55 + 1.21 + 0.21 |  |  | 3.43 = 1.11 + 0.67 + 1.83 - 0.18 | 4.18 = 1.10 + 0.69 + 2.73 - 0.34 |  |  | 3.20 = 1.10 + 0.68 + 1.30 + 0.13 | 3.31 = 1.11 + 0.63 + 1.53 + 0.03 |
| checkout, fewer calls, young shop |  |  |  |  | 14 = 11 + 0.66 + 2.14 + 0.13 | 16 = 11 + 0.69 + 3.26 + 0.62 |  |  | 12 = 8.94 + 0.70 + 2.97 - 0.18 | 14 = 8.90 + 0.72 + 4.42 + 0.43 |  |  | 12 = 8.84 + 0.74 + 2.55 + 0.13 | 13 = 9.05 + 0.69 + 3.54 - 0.21 |
| next order to pack, one statement, young shop |  |  |  |  | 3.50 = 2.20 + 0.24 + 0.78 + 0.29 | 3.82 = 2.24 + 0.24 + 1.13 + 0.20 |  |  | 4.19 = 2.23 + 0.25 + 1.44 + 0.26 | 4.93 = 2.23 + 0.24 + 2.76 - 0.30 |  |  | 4.00 = 2.23 + 0.27 + 1.27 + 0.23 | 4.64 = 2.23 + 0.26 + 1.50 + 0.65 |

## All nights

| Began on | State | |
|---|---|---|
| 2027-01-01 | as it should be | [data](results/2027-01-01T05-40-12-951Z.json) |
