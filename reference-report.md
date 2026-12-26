# Our reference runs

We ran `pnpm compare 8.0.1` on 14 standard machines of GitHub Actions on 26 December 2026: twelve x64 and two ARM machines, on seven kinds of processor. The [README](README.md#compare-your-table-with-ours) says how to hold yours against them.

## All runs

These are the shares over all ten requests. No run was left out. They ran the benchmark as it was at commit `bf09826`, which is part of [the pull request that added it](https://github.com/prisma/benchmarks/pull/1), and not of `main`. Each file has the samples of every round, and `pnpm show <file>` prints its report.

| Processor | 8.0.1 as a share of Prisma 7 | 8.0.1 as a share of `pg` | Prisma 7 as a share of `pg` | Samples |
|---|---:|---:|---:|---|
| AMD EPYC 7763 | 153% | 336% | 221% | [amd-epyc-7763-1.json](reference-runs/amd-epyc-7763-1.json) |
| AMD EPYC 7763 | 153% | 338% | 220% | [amd-epyc-7763-2.json](reference-runs/amd-epyc-7763-2.json) |
| AMD EPYC 7763 | 150% | 336% | 222% | [amd-epyc-7763-3.json](reference-runs/amd-epyc-7763-3.json) |
| AMD EPYC 7763 | 154% | 346% | 226% | [amd-epyc-7763-4.json](reference-runs/amd-epyc-7763-4.json) |
| AMD EPYC 9V45 | 177% | 433% | 244% | [amd-epyc-9v45-1.json](reference-runs/amd-epyc-9v45-1.json) |
| AMD EPYC 9V74 | 159% | 383% | 241% | [amd-epyc-9v74-1.json](reference-runs/amd-epyc-9v74-1.json) |
| AMD EPYC 9V74 | 161% | 380% | 236% | [amd-epyc-9v74-2.json](reference-runs/amd-epyc-9v74-2.json) |
| AMD EPYC 9V74 | 157% | 369% | 236% | [amd-epyc-9v74-3.json](reference-runs/amd-epyc-9v74-3.json) |
| AMD EPYC 9V74 | 159% | 386% | 241% | [amd-epyc-9v74-4.json](reference-runs/amd-epyc-9v74-4.json) |
| Intel Xeon Platinum 8370C | 165% | 395% | 240% | [intel-xeon-platinum-8370c-1.json](reference-runs/intel-xeon-platinum-8370c-1.json) |
| Intel Xeon Platinum 8370C | 166% | 393% | 238% | [intel-xeon-platinum-8370c-2.json](reference-runs/intel-xeon-platinum-8370c-2.json) |
| Intel Xeon Platinum 8573C | 172% | 443% | 257% | [intel-xeon-platinum-8573c-1.json](reference-runs/intel-xeon-platinum-8573c-1.json) |
| Neoverse-N2 | 157% | 366% | 234% | [neoverse-n2-1.json](reference-runs/neoverse-n2-1.json) |
| Neoverse-V3 | 181% | 415% | 230% | [neoverse-v3-1.json](reference-runs/neoverse-v3-1.json) |

## One whole report

This is the run whose share of Prisma 7 is in the middle of the 14. The README quotes it.

- This benchmark: commit bf09826384f6235dcf4a8327b552ea3b28de1dc6 of prisma/benchmarks
- Processor: AMD EPYC 9V74 80-Core Processor, x64, 2 cores
- Memory: 8 GB
- Operating system: Ubuntu 26.04.1 LTS, kernel 7.0.0-1024-azure
- Node: v24.22.3
- PostgreSQL: 18.7 (Debian 18.7-1.pgdg13+5), in a container
- pg: 8.23.1
- prisma7: 7.10.1
- 8.0.1: Prisma 8.0.1, commit c8a0cb512ee61966d008a03381d182ff147fda31 of prisma/orm
- Rounds: 5; the measured server has one core, what sends the requests has the others, and PostgreSQL may use any
- Load at the start: 2.1

Node CPU per request in µs, lowest round

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |            104 |            244 |            304 |            296 |
| customers                  |            189 |            358 |            670 |            637 |
| names                      |            148 |            299 |            547 |            547 |
| export                     |            823 |           1439 |           3251 |           3358 |
| loop                       |            663 |           1279 |           3167 |           3051 |
| order                      |            139 |            492 |            560 |            557 |
| account                    |            166 |            646 |            698 |            694 |
| signup                     |            109 |            237 |            379 |            387 |
| edit                       |            108 |            252 |            413 |            411 |
| checkout                   |            235 |            671 |            895 |            921 |

Node CPU as a share of pg, median of the rounds

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |           100% |           239% |           304% |           301% |
| customers                  |           100% |           193% |           356% |           343% |
| names                      |           100% |           199% |           381% |           389% |
| export                     |           100% |           175% |           391% |           391% |
| loop                       |           100% |           201% |           472% |           460% |
| order                      |           100% |           359% |           400% |           406% |
| account                    |           100% |           381% |           413% |           418% |
| signup                     |           100% |           231% |           355% |           356% |
| edit                       |           100% |           225% |           381% |           376% |
| checkout                   |           100% |           285% |           402% |           391% |
| all ten                    |           100% |           241% |           383% |           381% |

Node CPU as a share of prisma7, median of the rounds

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |            42% |           100% |           127% |           126% |
| customers                  |            52% |           100% |           182% |           178% |
| names                      |            50% |           100% |           194% |           194% |
| export                     |            57% |           100% |           218% |           225% |
| loop                       |            50% |           100% |           231% |           236% |
| order                      |            28% |           100% |           114% |           113% |
| account                    |            26% |           100% |           108% |           109% |
| signup                     |            43% |           100% |           155% |           161% |
| edit                       |            44% |           100% |           169% |           167% |
| checkout                   |            35% |           100% |           141% |           135% |
| all ten                    |            42% |           100% |           159% |           159% |

Node CPU as a share of the mean of 8.0.1 and its copy: median of the rounds, and their middle half

|                            |             pg |        prisma7 |          8.0.1 |   8.0.1 (copy) |
|---|---:|---:|---:|---:|
| customer                   |    33% (33–34) |    79% (78–80) | 100% (100–101) |  100% (99–100) |
| customers                  |    29% (28–29) |    55% (55–56) | 101% (100–102) |   99% (98–100) |
| names                      |    26% (26–26) |    52% (51–52) |   99% (99–100) | 101% (100–101) |
| export                     |    25% (25–27) |    45% (44–46) |  100% (99–100) | 100% (100–101) |
| loop                       |    21% (21–22) |    43% (41–45) |  102% (99–102) |   98% (98–101) |
| order                      |    25% (25–25) |    88% (87–92) |  100% (99–101) |  100% (99–101) |
| account                    |    24% (24–24) |    93% (92–93) |  100% (98–100) | 100% (100–102) |
| signup                     |    28% (28–29) |    63% (62–66) |    99% (99–99) | 101% (101–101) |
| edit                       |    26% (26–27) |    59% (59–60) | 100% (100–101) |  100% (99–100) |
| checkout                   |    26% (25–26) |    73% (71–74) | 101% (101–102) |    99% (98–99) |
| all ten                    |            26% |            63% |           100% |           100% |

"8.0.1 (copy)" is the same build as "8.0.1", so whatever lies between them is noise.

"all ten" is the geometric mean of the rows above it, so that each request counts alike.

Shares depend on the processor, so tables from two machines agree only roughly. The README says which conclusions hold on both.
