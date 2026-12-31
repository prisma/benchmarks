# Trial: can response time and traffic be measured on GitHub's standard machines?

**Yes for traffic and typical response time. Slow requests: yes with p95. With p99 only roughly for Prisma 8, and only from about five minutes of measuring per client.** The project isn't sunk. Three conditions matter:

- **Compare within one run.** Machines differ up to 2.8 times in speed, and the ratio between clients also depends on the processor.
- **Give Node one core and everything else the other three.** With two and two, PostgreSQL's cores were 95% busy under `pg`.
- **Don't publish "the highest rate at which 99% of requests stay under 50 ms".** Two copies of one build differed by up to 21%.

## How it was measured

The standard machines now have 4 cores. One machine ran everything: PostgreSQL 18 in memory, a 1 ms round trip by `tc netem`, Node 24.24.0, Prisma 7.10.1 and 8.0.1, 30 database connections, and all ten requests in equal parts. After 36 s of warm-up each, the clients took turns in random order, with the same requests on the same fixed schedule, timed from when each was due. "Planted" is Prisma 8 made to use 10% more CPU time. All clients gave the same 40 answers before and after every round.

I made nine full runs of three rounds, about 50 minutes each, in 10.0 machine hours altogether. Runs 1–6 measured 30 s per client at 400 requests/s, L1–L3 300 s.

## Traffic: requests per second that one Node process answers at full load (32 at once)

| Run | Processor | pg | Prisma 7 | Prisma 8 | copy | copy differs | P8/pg | P8/P7 | planted |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | Neoverse-N2 | 3215 | 1380 | 736 | 722 | -1.9% | 0.23 | 0.53 | -10.0% |
| L1 | Neoverse-N2 | 3322 | 1392 | 753 | 756 | 0.5% | 0.23 | 0.54 | -8.8% |
| 2 | Neoverse-V3 | 7458 | 3331 | 1345 | 1337 | -0.6% | 0.18 | 0.40 | -9.6% |
| 3 | EPYC 7763 | 2663 | 1413 | 782 | 785 | 0.4% | 0.29 | 0.55 | -8.6% |
| 6 | EPYC 7763 | 2729 | 1440 | 790 | 796 | 0.8% | 0.29 | 0.55 | -8.2% |
| L3 | EPYC 7763 | 2648 | 1369 | 756 | 755 | -0.1% | 0.29 | 0.55 | -8.2% |
| L2 | EPYC 9V74 | 3914 | 1869 | 958 | 963 | 0.5% | 0.25 | 0.51 | -8.5% |
| 4 | Xeon 8573C | 3639 | 1725 | 816 | 823 | 0.8% | 0.22 | 0.48 | -8.7% |
| 5 | EPYC 9V45 | 5894 | 2853 | 1378 | 1384 | 0.4% | 0.24 | 0.48 | -8.6% |

**Noise:** copies differ by up to 1.9% per run (`pg` 1.8%), and in runs 1–6 by up to 2.1% per round (`pg` 3.9%). Runs on the same processor model agree within about 0.01 in both ratios. The planted 10% should cost 9.1%, and every run found 8.2 to 10.0%.

## Response time at 400 requests/s, in ms

| Run | p50: pg / P7 / P8 / copy | p95: pg / P7 / P8 / copy | p99: pg / P7 / P8 / copy |
|---|---|---|---|
| 1 | 1.84 / 2.79 / 4.66 / 4.63 | 5.3 / 7.9 / 11.3 / 11.0 | 5.8 / 13.7 / 21.3 / 21.0 |
| 2 | 1.29 / 1.84 / 2.23 / 2.25 | 4.4 / 5.7 / 6.4 / 6.4 | 4.6 / 8.7 / 9.2 / 9.8 |
| 3 | 1.75 / 2.74 / 4.42 / 4.38 | 5.1 / 7.7 / 11.1 / 10.9 | 5.8 / 18.2 / 23.6 / 29.0 |
| 4 | 1.67 / 2.46 / 4.26 / 4.30 | 4.9 / 7.2 / 10.5 / 10.7 | 5.4 / 14.9 / 22.0 / 24.0 |
| 5 | 1.37 / 1.75 / 2.10 / 2.06 | 4.5 / 6.0 / 6.3 / 6.1 | 4.7 / 9.8 / 17.6 / 9.7 |
| 6 | 1.73 / 2.72 / 4.38 / 4.39 | 5.0 / 7.6 / 11.0 / 10.8 | 5.7 / 18.1 / 29.9 / 22.4 |
| L1 | 1.76 / 2.71 / 4.43 / 4.46 | 5.2 / 7.7 / 10.4 / 10.5 | 5.6 / 13.5 / 19.5 / 19.8 |
| L2 | 1.56 / 2.24 / 3.30 / 3.33 | 4.8 / 6.7 / 8.3 / 8.3 | 5.1 / 15.7 / 16.2 / 17.9 |
| L3 | 1.74 / 2.74 / 4.36 / 4.33 | 5.1 / 7.7 / 10.9 / 10.7 | 5.7 / 18.4 / 24.9 / 23.4 |

| Copies of Prisma 8 differ by up to | p50 | p95 | p99 |
|---|---:|---:|---:|
| 400/s, 30 s per client: per run (per round) | 2.0% (8.1%) | 2.7% (7.6%) | **45%** (165%) |
| 400/s, 300 s per client: per run (per round) | 0.8% (3.7%) | 2.0% (5.5%) | 10.3% (53%) |
| 100/s, 24 s per client: per run (per round) | 2.3% (5.4%) | 3.5% (6.1%) | 4.4% (24%) |

- **Copies of `pg` stay within 1.3% on all three,** so the machine isn't what makes p99 jump. Prisma 8 stops for roughly 50 to 130 ms about every 10 s. At 400/s, one stop slows close to 1% of the requests of a 10 s turn, so chance decides on which side of p99 it falls.
- **Garbage collection probably explains most stops.** In one logged run, 137 of the 186 Prisma 8 requests over 30 ms overlapped a collection of over 5 ms. With a second core for Node, only 52 were that slow. So the page must say how many cores the server had.
- **The load changes the picture.** At 100/s, Prisma 8's p50 was 0.91 to 1.03 times that of Prisma 7, at 400/s 1.19 to 1.74 times. 400/s is 30% of what Prisma 8 carries on the fastest machine and 55% on the slowest. Show several loads, never one.
- **Show each request by itself.** On an EPYC 7763 at 400/s, `account` took Prisma 7 4.5 ms and Prisma 8 3.1 ms, and `export` 3.1 and 5.5 ms. One figure for the mix hides that.

## How I know what the limit was

- **Node was:** at full load its core was 98 to 100% busy, the other three at most 59%. Other tenants took no time (steal 0%).
- **The load generator wasn't:** a server without a database answered 18,000 to 57,000/s, and in the full runs requests left at most 0.17 ms late (p99).
- **PostgreSQL wasn't, but `pg` comes closest:** two `pg` processes carried about 5,000/s where one carried 4,200 (x64), and 4,500 against 3,100 (ARM).
- **The delay wasn't:** before and after each full run it was 1.03 to 1.11 ms (p50) and at most 1.16 ms (p99), and no packet was dropped.

## What makes such measurements wrong

These side trials ran once each, so their sizes are rough.

- **A generator that waits for slow answers:** with a `pg` server that stops 300 ms every 5 s, it showed a p95 of 5.5 ms. The truth was 64 ms.
- **Too much load:** all failed requests of the full runs came from a step at 100% of capacity, where the queue only grows. No table above uses it.
- **A proxy for the delay** added 0.2 to 0.3 ms too much, and takes CPU time from PostgreSQL's cores. Use `netem`.
- **Ten connections** instead of 30 held `pg` back by 3 to 7% at full load with 32 requests at once, in four side trials. For Prisma 8 I saw no clear effect there (from 1% more to 3% less). With 64 at once, `pg` carried 2 to 7% less, and Prisma 8 5 to 7%.
- **Cold servers:** at 200/s, Prisma 8's p50 was 3.8 ms in the first 2 s and 2.4 ms after a minute.
- **The memory reducer** raised Prisma 8's p50 by about 10% at 10/s and 100/s. We switch it off, but users have it on.
- **One client after the other:** traffic drifted by up to 8% between rounds. Turns cancel that.

**What didn't work:** my first load generator sent requests 0.5 ms late, because Go rounds its timers to 1 ms. The two probe runs have this error, and no table uses them. "p95 under 50 ms" as a limit for traffic was better than p99, but copies still differed by up to 5.6% (`pg` 8.5%).

## What I would still doubt

- **`pg` at full load:** 20% more CPU time cost it only 12 to 14%, not 17%. I don't know why, so its traffic may be somewhat understated.
- **One machine for everything:** I didn't measure the delay under load. A run with PostgreSQL on disk looked the same, but was on another machine.
- **One day only:** processors will change from night to night, so a course over time needs a fixed reference version in every run, as today.
- **The mix:** a fifth of the requests read 500 rows, which few apps do.

`code/` has the programs of this trial, which was thrown away afterwards and doesn't run by itself. `main1.txt` (runs 1 to 6), `long.txt` (L1 to L3) and `slo.txt` have the full results as `main.mjs`, `long.mjs` and a similar script printed them. The two scripts are here to show how the figures were worked out. They don't run by themselves, because the time of every single response, 128 MB, and the file `brief.mjs` that reads it aren't in the repository.
