# What a Prisma 8 call costs, night by night

A workflow of this repository measures the newest build of Prisma 8 every night and writes this page. [The README on `main`](../main/README.md) explains the ten requests and how they are measured.

- **`dev`** is the newest build of `main` of [prisma/orm](https://github.com/prisma/orm).
- **The reference** is the one version that every `dev` is compared with. It stays the same until a build is faster, or until somebody accepts a slower one. The share of the reference is the column to follow over time.
- **Slower** means more than 3% over all ten requests, or more than 10% on one of them, in two runs on two machines. An issue then says so, until the cost is within 1.5% over all ten requests, and 5% on each.
- **Smaller differences are mostly noise.** Two copies of one build differed by up to 1.4% over all ten requests, and by up to 8.8% on one of them.
- The shares of the last release, Prisma 7 and `pg` rest on fewer samples, and those of Prisma 7 and `pg` also depend on the processor, which differs from night to night.

New issues are assigned to wmadden.

## The last night: 2027-01-02

`dev` was [8.1.0-dev.51](https://github.com/prisma/orm/commit/14fb5bb134bd46fe95a379d17c0aef87862f7a0e), and the reference [8.1.0-dev.50](https://github.com/prisma/orm/commit/120ba9c46777484dbce78d0958d60bd62dcd4961). It ran on AMD EPYC 9V74 80-Core Processor with Node v24.24.0.

Node's CPU time per request, of one build as a share of another:

|  | `dev` / reference | noise: copy / reference | `dev` / last release, 8.0.1 | `dev` / Prisma 7 | `dev` / `pg` |
|---|---:|---:|---:|---:|---:|
| customer  |    96.9% |   103.3% |      76% |      87% |     208% |
| customers |   100.9% |    99.8% |      56% |     102% |     186% |
| names     |    98.9% |   101.9% |      57% |     111% |     215% |
| export    |    99.7% |   100.1% |      39% |      98% |     173% |
| loop      |   100.0% |   101.4% |      38% |      98% |     189% |
| order     |    99.0% |   101.0% |      73% |      77% |     263% |
| account   |    98.9% |   100.1% |      67% |      72% |     254% |
| signup    |    99.5% |   102.1% |      70% |      95% |     232% |
| edit      |    96.2% |   100.6% |      62% |      97% |     239% |
| checkout  |   101.8% |   105.8% |      71% |     102% |     315% |
| all ten   |    99.2% |   101.6% |      60% |      93% |     224% |

## Every night

Shares are over all ten requests.

| Night | `dev` | Reference | Share of the reference | Share of the last release | Share of Prisma 7 | Share of `pg` | Judged | Processor |
|---|---|---|---:|---:|---:|---:|---|---|
| 2027-01-02 | [8.1.0-dev.51](https://github.com/prisma/orm/commit/14fb5bb134bd46fe95a379d17c0aef87862f7a0e) | 8.1.0-dev.50 | 99.2% | 60% of 8.0.1 | 93% | 224% | as before | AMD EPYC 9V74 80-Core Processor |
| 2027-01-01 | [8.1.0-dev.51](https://github.com/prisma/orm/commit/14fb5bb134bd46fe95a379d17c0aef87862f7a0e) | 8.1.0-dev.50 | 99.8% | 63% of 8.0.1 | 94% | 203% | as before | AMD EPYC 7763 64-Core Processor |
| 2026-12-31 | [8.1.0-dev.50](https://github.com/prisma/orm/commit/120ba9c46777484dbce78d0958d60bd62dcd4961) | 8.1.0-dev.37 | 82.8% | 63% of 8.0.1 | 94% | 199% | faster, new reference | AMD EPYC 7763 64-Core Processor |
| 2026-12-30 | [8.1.0-dev.37](https://github.com/prisma/orm/commit/e08a05a4213b5c873370d4e9c097827733975e77) | 8.1.0-dev.29 | 81.5% | 74% of 8.0.1 | 114% | 271% | faster, new reference | AMD EPYC 9V74 80-Core Processor |
| 2026-12-29 | [8.1.0-dev.30](https://github.com/prisma/orm/commit/8fe5cb86a9976420ec90ef9ba009481a652dd88a) | 8.1.0-dev.29 | 100.0% | 89% of 8.0.1 | 138% | 324% | as before | AMD EPYC 9V74 80-Core Processor |
| 2026-12-28 | [8.1.0-dev.30](https://github.com/prisma/orm/commit/8fe5cb86a9976420ec90ef9ba009481a652dd88a) | 8.1.0-dev.29 | 99.0% | 92% of 8.0.1 | 137% | 292% | as before | AMD EPYC 7763 64-Core Processor |
| 2026-12-27 | [8.1.0-dev.29](https://github.com/prisma/orm/commit/945d165b78ea9dffa9569952e1416e431722b8b8) | 8.0.1 | 89.9% | 90% of 8.0.1 | 139% | 328% | faster, new reference | AMD EPYC 9V74 80-Core Processor |

Every round's samples are in [`results`](results).
