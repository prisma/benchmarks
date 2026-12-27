# What a Prisma 8 call costs, night by night

A workflow of this repository measures the newest build of Prisma 8 every night and writes this page. [The README on `main`](../main/README.md) explains the ten requests and how they are measured.

- **`dev`** is the newest build of `main` of [prisma/orm](https://github.com/prisma/orm).
- **The reference** is the one version that every `dev` is compared with. It stays the same until a build is faster, or until somebody accepts a slower one. The share of the reference is the column to follow over time.
- **Slower** means more than 3% over all ten requests, or more than 10% on one of them, in two runs on two machines. An issue then says so, until the cost is within 1.5% over all ten requests, and 5% on each.
- **Smaller differences are mostly noise.** Two copies of one build differed by up to 1.4% over all ten requests, and by up to 8.8% on one of them.
- The shares of the last release, Prisma 7 and `pg` rest on fewer samples, and those of Prisma 7 and `pg` also depend on the processor, which differs from night to night.

**Nobody is assigned to new issues,** so only people who watch this repository learn of a slowdown. The variable `NIGHTLY_ASSIGNEE` of the repository changes that.

## The last night: 2026-12-27

`dev` was [8.1.0-dev.29](https://github.com/prisma/orm/commit/945d165b78ea9dffa9569952e1416e431722b8b8), and the reference [8.0.1](https://github.com/prisma/orm/commit/c8a0cb512ee61966d008a03381d182ff147fda31). It ran on AMD EPYC 9V74 80-Core Processor with Node v24.24.0.

Node's CPU time per request, of one build as a share of another:

|  | `dev` / reference | the same, second run | noise: copy / reference | `dev` / last release, 8.0.1 | `dev` / Prisma 7 | `dev` / `pg` |
|---|---:|---:|---:|---:|---:|---:|
| customer  |    97.4% |   100.7% |    97.6% |      98% |     113% |     268% |
| customers |    84.6% |    86.4% |    99.9% |      84% |     150% |     274% |
| names     |    90.5% |    89.3% |    99.9% |      91% |     170% |     325% |
| export    |    73.4% |    74.3% |   100.8% |      72% |     170% |     288% |
| loop      |    74.1% |    73.5% |    99.7% |      75% |     180% |     317% |
| order     |    96.8% |    99.8% |   102.0% |      97% |     106% |     370% |
| account   |    92.6% |    92.5% |   101.6% |      91% |     106% |     381% |
| signup    |    98.5% |    97.6% |    98.6% |      99% |     139% |     337% |
| edit      |    98.7% |    99.4% |    99.8% |      98% |     159% |     381% |
| checkout  |    97.4% |    98.6% |   100.2% |     100% |     124% |     365% |
| all ten   |    89.9% |    90.6% |   100.0% |      90% |     139% |     328% |

## Every night

Shares are over all ten requests.

| Night | `dev` | Reference | Share of the reference | Share of the last release | Share of Prisma 7 | Share of `pg` | Judged | Processor |
|---|---|---|---:|---:|---:|---:|---|---|
| 2026-12-27 | [8.1.0-dev.29](https://github.com/prisma/orm/commit/945d165b78ea9dffa9569952e1416e431722b8b8) | 8.0.1 | 89.9% | 90% of 8.0.1 | 139% | 328% | faster, new reference | AMD EPYC 9V74 80-Core Processor |

Every round's samples are in [`results`](results).
