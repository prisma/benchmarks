# Our reference report

This is the whole report of `pnpm compare` on a standard machine of GitHub Actions (`ubuntu-latest`), on 25 December 2026. The [README](README.md#compare-your-table-with-ours) says how to hold yours against it.

- Processor: AMD EPYC 9V74 80-Core Processor, x64, 2 cores
- Memory: 8 GB
- Operating system: Ubuntu 26.04.1 LTS, kernel 7.0.0-1024-azure
- Node: v24.22.3
- PostgreSQL: 18.7 (Debian 18.7-1.pgdg13+5), in a container
- pg: 8.23.1
- prisma7: 7.10.1
- latest: Prisma 8.0.1, commit c8a0cb512ee61966d008a03381d182ff147fda31 of prisma/orm
- Other packages that differ between the builds: none
- Rounds: 5; the measured server has one core, and what sends the requests has the others
- Load at the start: 1.4

Node CPU per request in µs, lowest round

|                            |             pg |        prisma7 |         latest |  latest (copy) |
|---|---:|---:|---:|---:|
| customer                   |            102 |            244 |            295 |            297 |
| customers                  |            192 |            363 |            645 |            636 |
| names                      |            150 |            294 |            544 |            548 |
| export                     |            815 |           1446 |           3332 |           3226 |
| loop                       |            674 |           1319 |           3092 |           3139 |
| order                      |            139 |            497 |            550 |            556 |
| account                    |            171 |            633 |            708 |            695 |
| signup                     |            111 |            246 |            385 |            383 |
| edit                       |            111 |            247 |            407 |            412 |
| checkout                   |            235 |            649 |            896 |            876 |

Node CPU as a share of pg, median of the rounds

|                            |             pg |        prisma7 |         latest |  latest (copy) |
|---|---:|---:|---:|---:|
| customer                   |           100% |           243% |           295% |           295% |
| customers                  |           100% |           191% |           346% |           332% |
| names                      |           100% |           196% |           376% |           374% |
| export                     |           100% |           175% |           401% |           405% |
| loop                       |           100% |           196% |           458% |           459% |
| order                      |           100% |           354% |           394% |           402% |
| account                    |           100% |           370% |           413% |           412% |
| signup                     |           100% |           234% |           349% |           341% |
| edit                       |           100% |           223% |           379% |           386% |
| checkout                   |           100% |           276% |           388% |           375% |

Node CPU as a share of prisma7, median of the rounds

|                            |             pg |        prisma7 |         latest |  latest (copy) |
|---|---:|---:|---:|---:|
| customer                   |            41% |           100% |           124% |           121% |
| customers                  |            52% |           100% |           180% |           174% |
| names                      |            51% |           100% |           189% |           191% |
| export                     |            57% |           100% |           228% |           228% |
| loop                       |            51% |           100% |           234% |           236% |
| order                      |            28% |           100% |           112% |           114% |
| account                    |            27% |           100% |           113% |           111% |
| signup                     |            43% |           100% |           149% |           147% |
| edit                       |            45% |           100% |           171% |           173% |
| checkout                   |            36% |           100% |           141% |           137% |

Node CPU as a share of the mean of latest and its copy: median of the rounds, and their middle half

|                            |             pg |        prisma7 |         latest |  latest (copy) |
|---|---:|---:|---:|---:|
| customer                   |    35% (33–35) |    82% (81–83) | 102% (100–102) |   98% (98–100) |
| customers                  |    30% (29–30) |    57% (56–57) | 102% (101–102) |    98% (98–99) |
| names                      |    27% (27–27) |    53% (52–53) |  100% (98–100) | 100% (100–102) |
| export                     |    25% (25–25) |    44% (43–44) |  101% (99–102) |   99% (98–101) |
| loop                       |    21% (21–22) |    42% (42–43) |  100% (99–105) |  100% (95–101) |
| order                      |    25% (25–26) |    89% (88–89) |    99% (99–99) | 101% (101–101) |
| account                    |    24% (24–24) |    88% (88–90) |  102% (97–103) |   98% (97–103) |
| signup                     |    29% (28–29) |    67% (67–68) | 101% (100–101) |   99% (99–100) |
| edit                       |    26% (25–26) |    59% (58–59) |   99% (98–101) |  101% (99–102) |
| checkout                   |    26% (26–26) |    72% (71–73) | 100% (100–102) |  100% (98–100) |

"latest (copy)" is the same build as "latest", so whatever lies between them is noise.

Shares depend on the processor, so tables from two machines agree only roughly. The README says which conclusions hold on both.
