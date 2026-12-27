# Our reference runs

We ran `pnpm compare 8.0.1` on 14 standard machines of GitHub Actions on 27 December 2026: twelve x64 and two ARM machines, on five kinds of processor. The [README](README.md#compare-your-table-with-ours) says how to hold yours against them.

## All runs

These are the shares over all ten requests. No run was left out. They ran the benchmark as it was at commit `c97c4e5`, which is part of [the pull request that moved it to Node 24.24.0, and gave the servers more time to warm up](https://github.com/prisma/benchmarks/pull/7), and not of `main`. Each file has the samples of every round, and `pnpm show <file>` prints its report.

| Processor | 8.0.1 as a share of Prisma 7 | 8.0.1 as a share of `pg` | Prisma 7 as a share of `pg` | Samples |
|---|---:|---:|---:|---|
| AMD EPYC 7763 | 151% | 329% | 219% | [amd-epyc-7763-1.json](reference-runs/amd-epyc-7763-1.json) |
| AMD EPYC 7763 | 152% | 333% | 219% | [amd-epyc-7763-2.json](reference-runs/amd-epyc-7763-2.json) |
| AMD EPYC 7763 | 151% | 333% | 219% | [amd-epyc-7763-3.json](reference-runs/amd-epyc-7763-3.json) |
| AMD EPYC 7763 | 152% | 329% | 219% | [amd-epyc-7763-4.json](reference-runs/amd-epyc-7763-4.json) |
| AMD EPYC 7763 | 152% | 332% | 218% | [amd-epyc-7763-5.json](reference-runs/amd-epyc-7763-5.json) |
| AMD EPYC 7763 | 152% | 336% | 221% | [amd-epyc-7763-6.json](reference-runs/amd-epyc-7763-6.json) |
| AMD EPYC 9V45 | 173% | 422% | 245% | [amd-epyc-9v45-1.json](reference-runs/amd-epyc-9v45-1.json) |
| AMD EPYC 9V45 | 175% | 426% | 243% | [amd-epyc-9v45-2.json](reference-runs/amd-epyc-9v45-2.json) |
| AMD EPYC 9V45 | 171% | 418% | 243% | [amd-epyc-9v45-3.json](reference-runs/amd-epyc-9v45-3.json) |
| AMD EPYC 9V45 | 172% | 420% | 243% | [amd-epyc-9v45-4.json](reference-runs/amd-epyc-9v45-4.json) |
| AMD EPYC 9V74 | 158% | 365% | 234% | [amd-epyc-9v74-1.json](reference-runs/amd-epyc-9v74-1.json) |
| Intel Xeon Platinum 8573C | 169% | 427% | 253% | [intel-xeon-platinum-8573c-1.json](reference-runs/intel-xeon-platinum-8573c-1.json) |
| Neoverse-N2 | 150% | 345% | 230% | [neoverse-n2-1.json](reference-runs/neoverse-n2-1.json) |
| Neoverse-N2 | 154% | 359% | 234% | [neoverse-n2-2.json](reference-runs/neoverse-n2-2.json) |

## One whole report

This is the run whose share of Prisma 7 is in the middle of the 14. The README quotes it.

- This benchmark: commit c97c4e5107747cc51b3e14dd8675542c7358233c of prisma/benchmarks
- Processor: Neoverse-N2, arm64, 2 cores
- Memory: 8 GB
- Operating system: Ubuntu 24.04.5 LTS, kernel 7.0.0-1020-azure
- Node: v24.24.0
- Flags of the measured servers: --no-memory-reducer
- PostgreSQL: 18.7 (Debian 18.7-1.pgdg13+5), in a container
- pg: 8.23.1
- prisma7: 7.10.1
- 8.0.1: Prisma 8.0.1, commit c8a0cb512ee61966d008a03381d182ff147fda31 of prisma/orm
- Rounds: 5, each with new servers that first get 30 seconds of load; the measured server has one core, what sends the requests has the others, and PostgreSQL may use any
- Load at the start: 0.4

Node CPU per request in µs, lowest round

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |            120 |            270 |            316 |            314 |
| customers                  |            202 |            377 |            695 |            704 |
| names                      |            162 |            334 |            624 |            627 |
| export                     |            833 |           1426 |           3578 |           3602 |
| loop                       |            673 |           1264 |           3390 |           3395 |
| order                      |            165 |            580 |            593 |            589 |
| account                    |            193 |            710 |            740 |            740 |
| signup                     |            137 |            304 |            412 |            417 |
| edit                       |            136 |            312 |            476 |            477 |
| checkout                   |            303 |            830 |           1025 |           1052 |

Node CPU as a share of pg, median of the rounds

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |           100% |           219% |           256% |           262% |
| customers                  |           100% |           188% |           352% |           342% |
| names                      |           100% |           205% |           380% |           378% |
| export                     |           100% |           174% |           434% |           440% |
| loop                       |           100% |           186% |           504% |           498% |
| order                      |           100% |           351% |           350% |           358% |
| account                    |           100% |           369% |           380% |           380% |
| signup                     |           100% |           224% |           307% |           303% |
| edit                       |           100% |           226% |           344% |           341% |
| checkout                   |           100% |           269% |           335% |           348% |
| all ten                    |           100% |           234% |           359% |           360% |

Node CPU as a share of prisma7, median of the rounds

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |            46% |           100% |           115% |           117% |
| customers                  |            53% |           100% |           184% |           186% |
| names                      |            49% |           100% |           185% |           190% |
| export                     |            57% |           100% |           248% |           253% |
| loop                       |            54% |           100% |           268% |           269% |
| order                      |            28% |           100% |           102% |           102% |
| account                    |            27% |           100% |           104% |           104% |
| signup                     |            45% |           100% |           136% |           135% |
| edit                       |            44% |           100% |           154% |           153% |
| checkout                   |            37% |           100% |           125% |           127% |
| all ten                    |            43% |           100% |           154% |           155% |

Node CPU as a share of the mean of 8.0.1 and its copy: median of the rounds, and their middle half

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |    39% (38–40) |    86% (85–87) |  100% (99–100) | 100% (100–101) |
| customers                  |    29% (29–29) |    54% (52–56) |  101% (99–101) |   99% (99–101) |
| names                      |    26% (26–27) |    53% (53–54) | 100% (100–100) | 100% (100–100) |
| export                     |    23% (23–23) |    40% (39–40) |    99% (99–99) | 101% (101–101) |
| loop                       |    20% (20–20) |    37% (37–38) | 100% (100–100) | 100% (100–100) |
| order                      |    28% (28–29) |    98% (97–99) | 101% (100–102) |   99% (98–100) |
| account                    |    26% (25–27) |    96% (95–97) | 100% (100–100) | 100% (100–100) |
| signup                     |    33% (32–33) |    74% (73–75) |   99% (99–100) | 101% (100–101) |
| edit                       |    29% (29–29) |    65% (65–66) | 100% (100–100) | 100% (100–100) |
| checkout                   |    29% (29–30) |    79% (79–80) |    99% (99–99) | 101% (101–101) |
| all ten                    |            28% |            65% |           100% |           100% |

"8.0.1 (copy)" is the same build as "8.0.1", so whatever lies between them is noise.

"all ten" is the geometric mean of the rows above it, so that each request counts alike.

Shares depend on the processor, so tables from two machines agree only roughly. The README says which conclusions hold on both.
