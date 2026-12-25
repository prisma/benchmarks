# Prisma ORM benchmarks

How much CPU time does an ordinary Prisma ORM call cost? This repository measures it for Prisma 8, next to Prisma 7 and the raw [`pg`](https://node-postgres.com) driver, on ten requests of a small shop: read a customer, list customers, read an order with its items, sign up, check out, and so on.

The queries are plain ORM calls, written the way the documentation teaches them. Nothing is prepared or tuned. You can run it yourself with one command.

## Run it

You need Linux, [pnpm](https://pnpm.io/installation), two processor cores, and Docker or Podman.

```bash
git clone https://github.com/prisma/benchmarks
cd benchmarks
pnpm install
pnpm compare
```

This compares `pg`, Prisma 7 and the last release of Prisma 8. It takes about 12 minutes, and the machine should have little else to do meanwhile. The command downloads what it needs and changes nothing outside this folder:

- **Node** in the version that we measure with, whichever you have.
- **PostgreSQL**, in a container that is removed at the end.
- **[`oha`](https://github.com/hatoo/oha)**, which sends the requests, as released on GitHub and checked against a checksum in this repository.

It sends no usage data, and switches that of the measured tools off.

To use a PostgreSQL of your own, set `SHOP_DATABASE_URL` to an **empty** database. The benchmark fills it, and changes and deletes rows in it. It refuses a database that has other tables.

**On macOS** the command works with a PostgreSQL of your own, but we don't trust its numbers: on the virtual Macs that we tried, two copies of one build differed by up to 11% on one request. We haven't tried it on a real Mac, or with a container on macOS.

## Read the table

This is one of the tables that the command prints: Node's CPU time per request, as a share of what `pg` takes. It comes from a standard machine of GitHub Actions on 25 December 2026, with Prisma 8.0.1, Prisma 7.10.1 and `pg` 8.23.1. The [whole report](reference-report.md) has the others.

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

The requests are:

| Request | What it does |
|---|---|
| `customer` | reads a customer by id |
| `customers`, `export` | read 50 and 500 customers |
| `names` | reads three columns of 50 customers |
| `loop` | adds up the ids of 500 customers in a loop over the result |
| `order` | reads an order with its customer and items |
| `account` | reads a customer with the last 10 orders and their items |
| `signup`, `edit` | create and change a customer |
| `checkout` | creates an order with three items, in a transaction |

- **`pg`** is the driver that both versions of Prisma use here. It shows what the same work costs without an ORM.
- **`latest`** is Prisma 8 under the npm tag `latest`, which is the version that `npm install` gives you.
- **`latest (copy)`** is the same build measured a second time. Whatever lies between the two is noise. Believe no difference that isn't clearly larger.

Compare clients by their shares, not by their microseconds, which depend on the machine. Each share is worked out in every round, and the table shows the median of the rounds. The last table that the command prints also shows the middle half of the rounds in brackets, such as `94% (91–99)`.

### Compare your table with ours

**Expect other numbers and the same picture.** Shares depend on the processor: on GitHub's machines, Prisma 8.0.1 took 3.3 to 4.4 times the CPU time of `pg` over all ten requests, depending on the processor that we got. What should hold on yours too:

- Prisma 8.0.1 takes more CPU time than Prisma 7 on every request, and 1.5 to 1.9 times as much over all ten.
- The gap is widest where many rows are read (`export`, `loop`: at least twice as much), and narrowest where related rows are read (`order`, `account`: 6 to 36% more).
- Both take at least 1.6 times as much as `pg` on every request, and Prisma 8.0.1 at least 2.7 times.

These hold in seven runs on four kinds of processor, x64 and ARM.

If yours shows something else, please open an issue with the whole report. It names the versions, the processor and the rest that we need.

## What it doesn't show

- **How long a request takes, or how many a server can answer.** It measures the CPU time of the Node process only. The time that PostgreSQL works, and that the network takes, comes on top and is often larger.
- **Prepared queries and hand-written SQL.** Both cost less than a plain call, and this benchmark is about plain calls.
- **Other databases, large results and long-running servers.** The largest request reads 500 rows, and each server lives for a few minutes.
- **Every version of Node.** With Node 24.24 and 26, some processes that run Prisma were up to 60% slower for long stretches, and we don't know why yet. We measure with a version that doesn't do this, because the table would otherwise show chance.
- **Small differences.** A run can't show a difference of 5% on one request. More rounds help: `--rounds 10`.

## Compare other versions

```bash
pnpm compare latest dev                # the last release and the newest build of main
pnpm compare 8.0.1 8.1.0-dev.19        # any published versions
pnpm compare latest --requests customer,signup --rounds 10
```

The first build is the one that is measured twice. Judge Prisma 8 against Prisma 7 only from runs with all ten requests, because a request that is measured alone gives another share.

To measure a change in [prisma/orm](https://github.com/prisma/orm), keep a build from before it, and compare your checkout with that. A name with a `/` is the path of a checkout, in which you have to run `pnpm install` first.

```bash
pnpm keep before ../orm                # builds the checkout and keeps it as "before"
# make the change
pnpm compare before ../orm
```

Kept builds are folders in `.builds/kept`. To replace one, delete it first.

## How it works

- `apps/` has the ten requests for each client: `pg.ts`, `prisma7.ts` and `prisma8-requests.ts`. Each app is an HTTP server that answers `/<request>?n=<number>`. All builds of Prisma 8 run the same app, so it may use only API that the oldest one has.
- **Every client returns the same data, or there is no report.** `scripts/check.ts` compares the answers of each client, and the rows that it stored, with those of `pg`. It does so before the first round, and at the end of every round, because a client that starts to answer wrongly may look fast.
- **Clients take turns.** For each request, each client is measured alone for half a second, four times, in a random order. The server has a core of its own, and `oha` uses the others. Every round starts new servers on fresh rows.
- **Each build is installed as you would install it,** from the npm registry, in a folder of its own. The report names the commit of prisma/orm that it was made from, and lists the packages by others of which the builds got different versions.
- The versions of Prisma 7, `pg` and Node are in `package.json`. The samples of every round are kept in `.builds/results`.

To work on the benchmark itself, run `pnpm lint`, `pnpm test` and `pnpm typecheck`. On a system for which Prisma 7 has no engines, such as NixOS, set `PRISMA_SCHEMA_ENGINE_BINARY` to the path of any program: Prisma 7 looks for that engine, but doesn't run it here.
