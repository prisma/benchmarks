# Our reference runs

We ran `pnpm compare 8.0.1` on 14 standard machines of GitHub Actions on 26 December 2026: twelve x64 and two ARM machines, on six kinds of processor. The [README](README.md#compare-your-table-with-ours) says how to hold yours against them.

## All runs

These are the shares over all ten requests. No run was left out. They ran the benchmark as it was at commit `300ecdc`, which is part of [the pull request that moved it to Node 24.24.0](https://github.com/prisma/benchmarks/pull/7), and not of `main`. Each file has the samples of every round, and `pnpm show <file>` prints its report.

| Processor | 8.0.1 as a share of Prisma 7 | 8.0.1 as a share of `pg` | Prisma 7 as a share of `pg` | Samples |
|---|---:|---:|---:|---|
| AMD EPYC 7763 | 155% | 350% | 226% | [amd-epyc-7763-1.json](reference-runs/amd-epyc-7763-1.json) |
| AMD EPYC 7763 | 155% | 350% | 226% | [amd-epyc-7763-2.json](reference-runs/amd-epyc-7763-2.json) |
| AMD EPYC 7763 | 155% | 344% | 221% | [amd-epyc-7763-3.json](reference-runs/amd-epyc-7763-3.json) |
| AMD EPYC 9V45 | 176% | 436% | 249% | [amd-epyc-9v45-1.json](reference-runs/amd-epyc-9v45-1.json) |
| AMD EPYC 9V45 | 178% | 447% | 251% | [amd-epyc-9v45-2.json](reference-runs/amd-epyc-9v45-2.json) |
| AMD EPYC 9V74 | 162% | 392% | 244% | [amd-epyc-9v74-1.json](reference-runs/amd-epyc-9v74-1.json) |
| AMD EPYC 9V74 | 156% | 374% | 239% | [amd-epyc-9v74-2.json](reference-runs/amd-epyc-9v74-2.json) |
| Intel Xeon 6973P-C | 177% | 471% | 266% | [intel-xeon-6973p-c-1.json](reference-runs/intel-xeon-6973p-c-1.json) |
| Intel Xeon Platinum 8573C | 171% | 455% | 265% | [intel-xeon-platinum-8573c-1.json](reference-runs/intel-xeon-platinum-8573c-1.json) |
| Intel Xeon Platinum 8573C | 174% | 448% | 257% | [intel-xeon-platinum-8573c-2.json](reference-runs/intel-xeon-platinum-8573c-2.json) |
| Intel Xeon Platinum 8573C | 175% | 450% | 259% | [intel-xeon-platinum-8573c-3.json](reference-runs/intel-xeon-platinum-8573c-3.json) |
| Intel Xeon Platinum 8573C | 169% | 455% | 267% | [intel-xeon-platinum-8573c-4.json](reference-runs/intel-xeon-platinum-8573c-4.json) |
| Neoverse-N2 | 159% | 372% | 235% | [neoverse-n2-1.json](reference-runs/neoverse-n2-1.json) |
| Neoverse-N2 | 158% | 374% | 236% | [neoverse-n2-2.json](reference-runs/neoverse-n2-2.json) |

## One whole report

This is the run whose share of Prisma 7 is in the middle of the 14. The README quotes it.

- This benchmark: commit 300ecdccdee2c84ab70b543d8d87b23fc136ad38 of prisma/benchmarks
- Processor: AMD EPYC 9V74 80-Core Processor, x64, 2 cores
- Memory: 8 GB
- Operating system: Ubuntu 26.04.1 LTS, kernel 7.0.0-1024-azure
- Node: v24.24.0
- Flags of the measured servers: --no-memory-reducer
- PostgreSQL: 18.7 (Debian 18.7-1.pgdg13+5), in a container
- pg: 8.23.1
- prisma7: 7.10.1
- 8.0.1: Prisma 8.0.1, commit c8a0cb512ee61966d008a03381d182ff147fda31 of prisma/orm
- Rounds: 5; the measured server has one core, what sends the requests has the others, and PostgreSQL may use any
- Load at the start: 2.2

Node CPU per request in µs, lowest round

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |            101 |            247 |            298 |            312 |
| customers                  |            186 |            364 |            638 |            652 |
| names                      |            146 |            291 |            545 |            574 |
| export                     |            828 |           1497 |           3331 |           3235 |
| loop                       |            668 |           1365 |           3287 |           3175 |
| order                      |            137 |            474 |            547 |            540 |
| account                    |            170 |            650 |            734 |            727 |
| signup                     |            107 |            247 |            382 |            373 |
| edit                       |            108 |            244 |            411 |            405 |
| checkout                   |            236 |            660 |            908 |            928 |

Node CPU as a share of pg, median of the rounds

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |           100% |           240% |           306% |           313% |
| customers                  |           100% |           196% |           359% |           356% |
| names                      |           100% |           202% |           415% |           409% |
| export                     |           100% |           183% |           416% |           397% |
| loop                       |           100% |           205% |           487% |           487% |
| order                      |           100% |           345% |           397% |           391% |
| account                    |           100% |           381% |           430% |           436% |
| signup                     |           100% |           244% |           358% |           364% |
| edit                       |           100% |           228% |           392% |           409% |
| checkout                   |           100% |           290% |           387% |           407% |
| all ten                    |           100% |           244% |           392% |           394% |

Node CPU as a share of prisma7, median of the rounds

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |            42% |           100% |           128% |           130% |
| customers                  |            51% |           100% |           183% |           185% |
| names                      |            49% |           100% |           201% |           199% |
| export                     |            55% |           100% |           227% |           224% |
| loop                       |            49% |           100% |           241% |           237% |
| order                      |            29% |           100% |           112% |           111% |
| account                    |            26% |           100% |           114% |           114% |
| signup                     |            41% |           100% |           153% |           155% |
| edit                       |            44% |           100% |           171% |           178% |
| checkout                   |            35% |           100% |           140% |           144% |
| all ten                    |            41% |           100% |           162% |           163% |

Node CPU as a share of the mean of 8.0.1 and its copy: median of the rounds, and their middle half

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |    33% (32–33) |    78% (76–80) |   99% (97–100) | 101% (100–103) |
| customers                  |    28% (28–28) |    55% (52–55) |  101% (99–101) |   99% (99–101) |
| names                      |    24% (24–25) |    50% (48–51) |  100% (98–101) |  100% (99–102) |
| export                     |    25% (23–25) |    45% (43–45) | 100% (100–101) |  100% (99–100) |
| loop                       |    21% (20–21) |    42% (42–42) | 100% (100–101) |  100% (99–100) |
| order                      |    25% (25–26) |    89% (89–90) | 101% (100–101) |   99% (99–100) |
| account                    |    23% (23–23) |    87% (87–89) |  100% (99–100) | 100% (100–101) |
| signup                     |    28% (27–28) |    65% (63–67) |   99% (99–101) |  101% (99–101) |
| edit                       |    25% (25–25) |    56% (56–57) |   98% (97–101) |  102% (99–103) |
| checkout                   |    25% (25–25) |    70% (69–75) |   99% (98–100) | 101% (100–102) |
| all ten                    |            25% |            62% |           100% |           100% |

"8.0.1 (copy)" is the same build as "8.0.1", so whatever lies between them is noise.

"all ten" is the geometric mean of the rows above it, so that each request counts alike.

Shares depend on the processor, so tables from two machines agree only roughly. The README says which conclusions hold on both.
