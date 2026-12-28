# What a Prisma 8 call costs, night by night

A workflow of this repository measures the newest build of Prisma 8 every night and writes this page. [The README on `main`](../main/README.md) explains the ten requests and how they are measured.

- **`dev`** is the newest build of `main` of [prisma/orm](https://github.com/prisma/orm).
- **The reference** is the one version that every `dev` is compared with. It stays the same until a build is faster, or until somebody accepts a slower one. The share of the reference is the column to follow over time.
- **Slower** means more than 3% over all ten requests, or more than 10% on one of them, in two runs on two machines. An issue then says so, until the cost is within 1.5% over all ten requests, and 5% on each.
- **Smaller differences are mostly noise.** Two copies of one build differed by up to 1.4% over all ten requests, and by up to 8.8% on one of them.
- The shares of the last release, Prisma 7 and `pg` rest on fewer samples, and those of Prisma 7 and `pg` also depend on the processor, which differs from night to night.

**Nobody is assigned to new issues,** so only people who watch this repository learn of a slowdown. The variable `NIGHTLY_ASSIGNEE` of the repository changes that.

## The last night: 2026-12-28

`dev` was [8.1.0-dev.30](https://github.com/prisma/orm/commit/8fe5cb86a9976420ec90ef9ba009481a652dd88a), and the reference [8.1.0-dev.29](https://github.com/prisma/orm/commit/945d165b78ea9dffa9569952e1416e431722b8b8). It ran on AMD EPYC 7763 64-Core Processor with Node v24.24.0.

Node's CPU time per request, of one build as a share of another:

|  | `dev` / reference | noise: copy / reference | `dev` / last release, 8.0.1 | `dev` / Prisma 7 | `dev` / `pg` |
|---|---:|---:|---:|---:|---:|
| customer  |    99.3% |    99.4% |      97% |     111% |     221% |
| customers |    99.1% |    99.2% |      87% |     147% |     245% |
| names     |    98.8% |    98.5% |      89% |     158% |     274% |
| export    |    96.5% |   100.1% |      78% |     175% |     285% |
| loop      |    99.0% |    97.2% |      77% |     180% |     316% |
| order     |    98.8% |    99.4% |      95% |      98% |     323% |
| account   |    99.2% |    98.2% |      98% |     101% |     334% |
| signup    |    99.0% |   101.1% |      97% |     140% |     277% |
| edit      |    99.7% |    99.6% |     100% |     158% |     329% |
| checkout  |   100.9% |    98.9% |     102% |     127% |     344% |
| all ten   |    99.0% |    99.2% |      92% |     137% |     292% |

## Every night

Shares are over all ten requests.

| Night | `dev` | Reference | Share of the reference | Share of the last release | Share of Prisma 7 | Share of `pg` | Judged | Processor |
|---|---|---|---:|---:|---:|---:|---|---|
| 2026-12-28 | [8.1.0-dev.30](https://github.com/prisma/orm/commit/8fe5cb86a9976420ec90ef9ba009481a652dd88a) | 8.1.0-dev.29 | 99.0% | 92% of 8.0.1 | 137% | 292% | as before | AMD EPYC 7763 64-Core Processor |
| 2026-12-27 | [8.1.0-dev.29](https://github.com/prisma/orm/commit/945d165b78ea9dffa9569952e1416e431722b8b8) | 8.0.1 | 89.9% | 90% of 8.0.1 | 139% | 328% | faster, new reference | AMD EPYC 9V74 80-Core Processor |

Every round's samples are in [`results`](results).
