# How the tools around us present performance, and teach it

Looked at on 31 December 2026 in Chromium, 1440 and 390 pixels wide, except where a line says otherwise. This adds to the [report on benchmarks and surveys](benchmarks-and-surveys.md), which covered well-known benchmark and survey sites. Here the subject is our own field: ORMs, databases, runtimes, build tools, frameworks and hosts. "I infer" marks what goes beyond what I saw.

## The main findings

### 1. Almost nobody joins results and advice, which is what we plan to do

Results stand on a benchmark page or in a repository. Advice stands in the documentation, mostly without a number. [Drizzle](https://orm.drizzle.team/benchmarks) doesn't link one to the other. The guides of [Rails](https://guides.rubyonrails.org/active_record_querying.html#n-1-queries-problem), [Django](https://docs.djangoproject.com/en/6.1/topics/db/optimization/) and [TypeORM](https://typeorm.io/docs/performance-optimization/introduction/) say what to do and don't say what it saves in time. Rails at least counts: "2 queries, as opposed to the 11".

Two join them best, and both are worth studying:

- **[fast-ruby](https://fastruby.github.io/fast-ruby/?view=does-it-hold)** turns each piece of advice into a claim and tests it on every Ruby version. Its second view asks **"Which fast-ruby advice holds on your Ruby?"** You pick your version and get 78 pieces of advice, sorted into "Holds" (71), "Tie" (6) and "Does not hold" (1). Each has a row of dots, one for each version. The first view shows the same idioms as charts across versions, each with a sentence above it.
- **Microsoft's [guide to EF Core](https://learn.microsoft.com/en-us/ef/core/performance/performance-diagnosis)**, the .NET ORM, measures one task written four ways: averaging a column. Loading all entities takes 2,860 µs and 1,310 KB, and letting the database calculate takes 627 µs and 33 KB. It does this in only a few places, and the table is raw output of the measuring tool.

### 2. vlt's benchmarks do nearly everything that makes results easy to share and to cite

[benchmarks.vlt.io](https://benchmarks.vlt.io/package-managers/clean) compares package managers every night, and is published by a company that makes one of them. It does this:

| What makes a result easy to rely on and cite | What vlt does |
| --- | --- |
| Each result stands by itself | One page per scenario. The heading is the finding: "`bun` is fastest at 1.48s, 12.7× faster than `npm`." Below it: what is measured, date and machine |
| A cited link keeps saying the same | `?date=2026-12-10` shows that run, under an orange band: "A snapshot report from Dec 10, 2026, not the latest run. See the latest" |
| A posted link shows this result | The picture for sharing is made from that very run, with its date |
| Easy to cite | A box "Cite this page" with URL, BibTeX and APA |
| Agents are readers | Each page also as Markdown (add `.md`) with the same filters, an [`llms.txt`](https://benchmarks.vlt.io/llms.txt) that explains how to read the results, a JSON interface, an MCP server, and a prompt to copy |
| Bad results as openly as good | vlt is 5th of 10 in the average of all package manager tests, and 10th in the table of 14 task runners, one of which isn't ranked. There the heading says "`npm`, the baseline, is fastest" |
| Say who is speaking | On every page: "Disclosure. vlt publishes this benchmark, and vlt is one of the tools it measures" |

**Its weaknesses are warnings:**

- **The heading ignores the noise.** That "12.7×" stands above a table which gives bun's spread as ±57.8%. fast-ruby does better: it calls results a tie if they lie within the measured noise, and marks noisy tests.
- **It opens on a result and never says what the site is for.** The address without a path leads to the average for registries, where vlt wins. The explanation is on a separate page.
- **The shared picture lacks the conditions:** no machine, no versions.
- **It gives no advice,** and the pages are long.
- **Openness doesn't prevent mistakes.** Its own team [reported](https://github.com/vltpkg/benchmarks/issues/210) that one test project was adapted for vlt only. Without that, pnpm made hundreds of lookups that failed, and npm, Yarn and Bun each downloaded a package that they had locally. The issue is closed. I didn't check from when the published results are free of it.

### 3. Vendors are attacked over unequal setups and left-out cases, seldom over slow results

| Case | What happened |
| --- | --- |
| Turbopack against Vite, 2022 | Vercel claimed "10× faster". Vite's author [measured again](https://github.com/yyx990803/vite-vs-next-turbo-hmr/discussions/8) and found another compiler on Vite's side. With the same one, one of two cases was equal, and Turbopack led by less than 2× in the other |
| pnpm, 2026 | pnpm compared itself with Bun and Yarn. [Mistakes](https://socket.dev/blog/pnpm-12) with warm and cold caches made the ranking unreliable. pnpm took both off its page, and says that it can't claim to be fastest |
| Vercel against Cloudflare, 2025 | An independent developer ran [six tests](https://github.com/t3dotgg/cf-vs-vercel-bench). Vercel's [article](https://vercel.com/blog/fluid-compute-benchmark-results) has a table of five. The missing one is the one in which Cloudflare won (23 s against 36 s), and I found no mention of it |
| The answer to it | Cloudflare [explained](https://blog.cloudflare.com/unpacking-cloudflare-workers-cpu-performance-benchmarks/) which part was its fault, which was the test's, what it repaired, and which gap remains. It thanked the critic. This is the best reply to a bad result that I found |
| Drizzle against Prisma, 2024 | A founder of Prisma [reported](https://github.com/drizzle-team/drizzle-benchmarks/pull/5) that almost the entire gap came from two search queries, which used a preview feature of Prisma. Drizzle's team replied that nothing in the setup was accidental, and took both queries out in August. In October, it still reported a peak of about 2,200 to 2,400 requests per second for Prisma and 8,500 to 8,700 for Drizzle, on a machine that ran server and database together. See [Drizzle](#drizzle) |

### 4. Old results pose as new ones, even on respected sites

- [Neon's latency page](https://neon-latency-benchmarks.vercel.app/) speaks of "tracking real-world latency". Its chart ends on 31 July, and nothing says so.
- [SWC](https://swc.rs/docs/benchmarks) says it measures "on every commit". The last update was 8 July 2024. It does print that date.
- [pnpm](https://pnpm.io/benchmarks) says "Data fetched Dec 31, 2026". Its [data](https://github.com/pnpm/benchmarks/blob/main/benchmarks.json) was measured on 27 December. Fetched isn't measured.
- [SQLite](https://sqlite.org/speed.html) is the honest exception: it removed an outdated comparison, and says at the same address that it was "hopelessly out-of-date".

### 5. Advice for agents spreads fast, but its numbers have no source

Vercel, Supabase, PlanetScale, Neon and Drizzle publish "skills", which are instructions that a coding agent loads. [Vercel's](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices) and [Supabase's](https://github.com/supabase/agent-skills/tree/main/skills/supabase-postgres-best-practices) have the same form: one file for each rule, an impact from "CRITICAL" to "LOW", a wrong and a right example. Supabase's rule on N+1 promises "10-100x fewer database round trips", and Vercel's on parallel requests "2-10× improvement". The files I read link to no measurement.

### 6. Advice is most useful when it says how to find the mistake in your own code

[Convex](https://docs.convex.dev/understanding/best-practices/) gives each rule the same parts: "Why?", "Examples" with ❌ and ✅, and **"How?"**. The last gives a search pattern for your own code, and names a lint rule if there is one. Ruby has tools that go further: [Prosopite](https://github.com/charkost/prosopite) finds repeated queries in a running app and suggests the repair. Rails and Laravel can be set to [refuse](https://guides.rubyonrails.org/active_record_querying.html#strict-loading) loading that causes N+1.

### 7. Nobody answers "will my app be fast enough?" here either

The nearest are two. [turbopuffer](https://turbopuffer.com/docs/performance), a search database, keeps typical response times (p50, p90, p99, with the size of the data) beside its advice. [Neon](https://neon-latency-benchmarks.vercel.app/) splits a response into connecting, querying and starting, and explains each in a sentence that contains the number. That is the best example of splitting a time into its parts, which our visitors need to know whose fault a slow request is.

EF Core and Electric say instead that you must measure for yourself. That is true, and it leaves the visitor with nothing.

## How they say what they are

| Site | Its words | What they do |
| --- | --- | --- |
| fast-ruby | "Which fast-ruby advice holds on your Ruby?" "Every benchmark names the idiom it claims is fastest. We run each one on every Ruby […] and check whether the claim still wins on that Ruby." | The visitor's question, then how it is answered. **The best one** |
| pnpm | "How fast is pnpm, really? We install two real projects with npm, two generations of pnpm, and three pnpm configurations — and install Node.js itself against fnm and nvm." | A question, then what is done. No claim |
| vlt, page "About" | "Install and run times for JavaScript tools, measured nightly on identical runners and published in full, failures included." | What, how often, and why to trust it |
| Neon | "An open-source project tracking real-world latency experiences on Neon Postgres." | What it is |
| Database-like ops benchmark | "We also include the syntax being timed alongside the timing. This way you can immediately see whether you are doing these tasks or not, and if the timing differences matter to you or not. A 10x difference may be irrelevant if that's just 1s vs 0.1s on your data size." | How to read it for your own case |
| Electric | Lists its goals, then what the page indicates, then "You **must** test Electric yourself" | Purpose, then a warning before any result |
| Drizzle | "~~Biased~~ Meaningful benchmarks. We ran perf tests, results are in the awesome dashboard below. Take them with a grain of salt, ofc" | A joke that disarms. Says nothing about what was measured |
| Prisma, today | "benchmarked against Prisma 7 and the raw pg driver: ~90% of raw driver throughput in a 5× smaller bundle" | The claim comes before the subject |
| The Guild (GraphQL gateways) | "Use our open-source data to make a confident architectural choice." | What it is for: a decision |
| Django, Rails, Deno's benchmark grid | A title or one sentence | For the makers, not for users |

## Drizzle

[Benchmark page](https://orm.drizzle.team/benchmarks), [repository](https://github.com/drizzle-team/drizzle-benchmarks) (results renewed 20 November 2026).

**What it shows.** One page: a recording of a load test that plays when you arrive. Left Drizzle, right another tool; for each, response time, requests per second and processor load, while the number of users grows to 4,800. A menu offers three pairs: Go, which comes first, Prisma 8 (rc.33) and Prisma 7. Another menu chooses the runtime and, for Drizzle, the database driver. Below are "How it works" and instructions to repeat it.

**How it treats results.**

- The page states one result in words, its own peak: 23.8k requests per second at about 55 ms p95. It states none for Prisma. To learn the difference you have to watch, and after 45 seconds at the default speed the recording hadn't reached the end.
- The address doesn't change when you choose Prisma 8, so you can't link to that comparison. There is no picture for sharing, no history and no older result. The page has no date.
- All requests are mixed into one curve. In 2024, a founder of Prisma asked for [results for each query](https://github.com/drizzle-team/drizzle-benchmarks/pull/5). There are still none.
- By default, Drizzle runs on its own driver and Prisma on `pg`. The small settings panel says so. For Prisma 8, all queries are prepared, as for Drizzle. By the readme, Prisma 7 runs with its defaults; a run with named statements was made, but isn't in the menu.
- The code says that the published runs leave out the [search requests](https://github.com/drizzle-team/drizzle-benchmarks/blob/main/bench/requests.ts), the ones disputed in 2024. The page doesn't mention it.
- On a phone, everything is blurred behind a moving joke, "Launch your DevOps experience 🚀".

**How it teaches.** The documentation has two short pages under "Performance": [prepared statements](https://orm.drizzle.team/docs/perf-queries) ("extreme performance benefits", without a number) and [serverless](https://orm.drizzle.team/docs/perf-serverless). A page called [Gotchas](https://orm.drizzle.team/docs/gotchas) contains one sentence: "This will be a library of gotchas". Nothing links to the benchmarks.

**Agents.** The documentation has `llms.txt`, Markdown pages and skills. The benchmark page has no Markdown version, and `llms.txt` doesn't mention it. An agent that reads the page as text gets the one number for Drizzle and none for Prisma.

**What people say.** The oldest open doubt is an issue titled ["Are the benchmarks really unbiased?"](https://github.com/drizzle-team/drizzle-benchmarks/issues/8), about one tool being tuned and the other not. In 2024 it took months until an update to Prisma's version was [answered](https://github.com/drizzle-team/drizzle-benchmarks/pull/2). Articles quote single numbers from tweets, according to search extracts.

**Take:** the lack of pretence; load that rises until something gives way; processor load beside response time; how completely the repository explains its machine, warm-up and pitfalls. **Avoid:** results that exist only in motion, one curve for all requests, no address, an unusable phone page.


## The other sites

### ORMs and query builders

| Tool | What there is | Worth knowing |
| --- | --- | --- |
| Rails, Active Record | [Querying guide](https://guides.rubyonrails.org/active_record_querying.html) with N+1; [tuning guide](https://guides.rubyonrails.org/tuning_performance_for_deployment.html). No official benchmark site for Rails that I found | [Ruby's own benchmarks](https://rubybench.github.io/) include `activerecord` and `railsbench`, but compare Ruby versions. `speed.yjit.org` now leads to speed.ruby-lang.org and stopped on 20 September; RubyBench is dated today. Its chart stayed empty in my browser |
| Django | [Benchmark grid](https://django.github.io/django-asv/), current to 30 December; two guides | Dozens of small curves named like `query_prefetch_related`. For Django's makers only. The [guide](https://docs.djangoproject.com/en/6.1/topics/db/optimization/) is the best-written one without numbers: "Profile first", then work at the right level. The [other](https://docs.djangoproject.com/en/6.1/topics/performance/) ranks the same count as fast, slower and slower still, in words. No link between grid and guides |
| EF Core (.NET) | [Guide in six pages](https://learn.microsoft.com/en-us/ef/core/performance/) | See finding 1. Ordered by task: diagnose, query, update, model. Shows the SQL of both ways. [Second measured case](https://learn.microsoft.com/en-us/ef/core/performance/modeling-for-performance): ways to store inheritance |
| Dapper (.NET) | [Table in the readme](https://github.com/DapperLib/Dapper) | Many tools down to the microsecond, on versions of 2023. Independent of vendors: [RawDataAccessBencher](https://github.com/FransBouma/RawDataAccessBencher), whose author sells one of the tools tested |
| SQLAlchemy (Python) | [Performance questions](https://docs.sqlalchemy.org/en/21/faq/performance.html) | Headings are complaints: "Why is my application slow after upgrading to 1.4 and/or 2.x?", "I'm inserting 400,000 rows with the ORM and it's really slow!" **Take this wording for symptoms** |
| Diesel (Rust) | [Results over time](https://github.com/diesel-rs/metrics) against rivals, run by a bot | Sorted by trivial, medium, related records, inserts: close to our tasks. Only pictures in a readme |
| Tortoise (Python) | [Benchmark](https://github.com/tortoise/orm-benchmarks) of eight ORMs on three databases | A column "Best" beside a table of raw numbers. Published by one of the eight |
| Go ORMs | [go-orm-benchmarks](https://github.com/efectn/go-orm-benchmarks) | Automatic, with the note "Benchmark results may sometimes be wrong" |
| Gel, formerly EdgeDB | [IMDBench](https://github.com/geldata/imdbench) and [article](https://www.geldata.com/blog/why-orms-are-slow-and-getting-slower), 2022 | Explains *why* ORMs are slow before it measures, and simulates 1 ms of network. Ends by selling its own product as the "third way", which spends the trust. Its picture of Prisma is from 2022 and still found |
| jOOQ (Java) | [Article on benchmarking](https://www.jooq.org/benchmark) | Gives words ("Fast", "Rather slow") and no numbers, "because we don't want you to draw any conclusions". Honest, and useless for a decision |
| Hibernate (Java) | Chapters on tuning in the [short guide](https://docs.hibernate.org/orm/current/introduction/html_single/) and user guide | Text only. The well-known teacher is [Vlad Mihalcea](https://vladmihalcea.com/tutorials/hibernate/), outside the project |
| Laravel, Doctrine, GORM, TypeORM | Advice in the documentation | No numbers. Laravel can [forbid lazy loading](https://laravel.com/php/docs/eloquent) outside production |
| Postgres.js, better-sqlite3 | Results in the repositories ([1](https://github.com/porsager/postgres-benchmarks), [2](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/benchmark.md)) | On Node 12, so many years old, and dated. Postgres.js says that in daily use the difference is likely not to matter |
| Independent comparison | [Gold Lapel](https://goldlapel.com/grounds/orm-performance/postgresql-orm-performance-benchmark) (read as text, no screenshot) | Seven ORMs from five languages, task by task. Uses Prisma 5.20. Such pages keep old Prisma results in circulation |

### TypeScript and the tools rewritten in Rust or Go

They mostly show one kind of result: the same work before and after, on projects that people know.

- **[TypeScript 7](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)** (Go). Five known projects, seconds for 6 and 7, and the factor. It says what the change means in a working day before it shows a number. **Good for "Prisma 7 to 8":** the previous version is the comparison, and no rival appears. The [performance page](https://github.com/microsoft/TypeScript/wiki/Performance) for users is separate; it has rules for code that compiles easily, then how to investigate, and opens with "Read carefully before you jump to conclusions". I found no public dashboard.
- **[Oxc](https://oxc.rs/docs/guide/benchmarks)** (Rust). Sentences with factors, each with a link to a repository, and one fair note: the comparison with Biome is "not an apple-to-apple comparison", because Biome does more. No date, no version.
- **[Rspack's comparison](https://github.com/rstackjs/build-tools-performance)** (Rust). Measured today by a public run, eleven tools, a command for each case. The most complete of this group, as a readme.
- **[pnpm 12](https://pnpm.io/benchmarks)** (Rust). See findings 3, 4 and the opening above. Names each case by a situation: "A fresh clone. Nothing cached.", "Reinstalling a project you already have." It adds a total weighted by how often each occurs, and says which weights. Its repository separates measuring from presenting: ["This repository measures; it does not present."](https://github.com/pnpm/benchmarks)
- **[Bun](https://bun.com/)**. Results on the front page, one for each tool it replaces, with versions, machine and a link "reproduce" on some. Everything shown is a win.
- **[Rolldown](https://rolldown.rs/), [esbuild](https://esbuild.github.io/), [Lightning CSS](https://lightningcss.dev/), [Ruff](https://docs.astral.sh/ruff/), [Tailwind 4](https://tailwindcss.com/blog/tailwindcss-v4), [Vite 8](https://vite.dev/blog/announcing-vite8)**. One chart or factor at the start. esbuild also explains [why](https://esbuild.github.io/faq/#why-is-esbuild-fast) it is fast. [uv](https://github.com/astral-sh/uv/blob/main/BENCHMARKS.md) puts its reservations before the charts and states what each case corresponds to in practice.
- **[SWC](https://swc.rs/docs/benchmarks)**. Stopped in 2024, see finding 4.
- **[Biome](https://biomejs.dev/)**. Front page looked at. The address I tried for its benchmark file is gone.

### Frameworks and runtimes

- **Next.js.** [An article](https://nextjs.org/blog/how-nextjs-makes-your-apps-safer-faster-and-better-with-every-release) of 10 December on how each release is measured. It runs the *old* version twice to learn the noise, and compares weekly with the last stable release to catch slow drift. It publishes setbacks that were caught, with numbers. It chose what matters to people running apps, and not to makers. Useful for how we measure, and as a model for articles by those who work on Prisma ORM.
- **[Fastify](https://fastify.dev/benchmarks/)**. Clean bars, versions, date, "illustrative comparison". The request returns "hello world". [Hono](https://hono.dev/docs/concepts/benchmarks) shows screenshots of a terminal and old versions.
- **[FastAPI](https://fastapi.tiangolo.com/benchmarks/)**. Explains with which tools a comparison is fair, layer by layer: a framework can't be faster than what it runs on. **That is the best explanation for `pg` beside Prisma.** No numbers of its own; it points to TechEmpower.
- **[Deno](https://deno.com/benchmarks)**. Many charts for its makers; each can be downloaded as picture or CSV, and each point leads to its change in the code.
- **[GraphQL gateways](https://the-guild.dev/graphql/hive/federation-gateway-performance)**. Shows reliability and compatibility beside speed, so that a fast tool with failures can't win quietly. The publisher's own tool leads.
- **Vue, SvelteKit, Angular, React, Symfony, Vite.** Performance guides without measured effects. Vite's starts from symptoms: "Slow server starts", "Slow page loads", "Slow builds".
- **[Go](https://perf.golang.org/dashboard/), [Python](https://speed.python.org/), [PyPy](https://speed.pypy.org/), [Firefox](https://arewefastyet.com/)**. Dashboards for makers. None adapts to a phone.

### Databases

- **[ClickHouse, version by version](https://benchmark.clickhouse.com/versions/)**. More than a hundred versions down to 2018 or earlier on the same machine, each clickable. Nobody shows more history. The wall of buttons is the same as in ClickBench. Its [optimization guide](https://clickhouse.com/docs/guides/clickhouse/performance-and-monitoring/query-optimization) lets you enter where you are: diagnose, isolate, choose.
- **[PlanetScale](https://planetscale.com/benchmarks)**. As in the first report. New to note: it asks for corrections by e-mail in the third paragraph, lists a provider that "declined access", and its `llms.txt` points agents to the benchmarks.
- **Neon.** See findings 4 and 7. Its [article](https://neon.com/docs/guides/benchmarking-latency) teaches how to measure a database that sleeps.
- **Supabase.** [Realtime results](https://supabase.com/docs/guides/realtime/benchmarks) in the documentation, described by scenario; a [page on row security](https://supabase.com/docs/guides/database/postgres/row-level-security-performance) that first asks you to confirm the cause, then shows wrong and right.
- **[SQLite](https://sqlite.org/np1queryprob.html)**: "Many Small Queries Are Efficient In SQLite". N+1 isn't a problem there, because no network lies between. **So our advice on N+1 has to name the database** when others follow PostgreSQL.
- **[Electric](https://electric.ax/docs/sync/reference/benchmarks)**. Shows the good case and the bad case of a query in two charts below each other. Promised automation and an open repository are still announced as future.
- **DuckDB's [comparison of tools](https://duckdblabs.github.io/db-benchmark/)** shows the code beside each time. **[Polars](https://polars.io/posts/benchmarks/)** publishes articles and explains its rules.
- **Redis, PostgreSQL, MongoDB, Firebase, TiDB, YugabyteDB, pganalyze.** Instructions for measuring or lists of causes, for administrators more than for app developers. The PostgreSQL wiki's [collection](https://wiki.postgresql.org/wiki/Performance_Optimization) is mostly old links.

### Hosts

- **Vercel** has no lasting benchmark page that I found. It has articles, results of single launches, [Speed Insights](https://vercel.com/docs/speed-insights) for your own app, and the skill. The [article on the skill](https://vercel.com/blog/introducing-react-best-practices) has the best argument for an order: start with what costs most, because "if a request waterfall adds 600ms", small repairs don't matter.
- **Cloudflare:** the reply in finding 3, and [best practices for Workers](https://developers.cloudflare.com/workers/best-practices/) with good and bad code.
- **[Lambda cold starts](https://maxday.github.io/lambda-perf/)**, by one person. Plays ten starts for each runtime, renewed daily. It needs no explanation, because the length of the wait *is* the result. Unlike Drizzle's, the numbers stand below.

## Looked at, and nothing to take

No benchmark or performance teaching found on the pages I opened. This doesn't prove that none exists deeper in the documentation.

- **ORMs and clients:** Kysely, MikroORM (the address for a performance page is gone), Sequelize, Objection, Knex, Mongoose, Zapatos, PgTyped, Slonik, SeaORM, sqlx, sqlc, ent, Bun ORM for Go (monitoring only), Piccolo, Peewee (N+1 as a topic), Pony, Sequel, ROM, Exposed, Ecto.
- **Others:** tRPC, Turborepo, Nx (a page "Benchmarks" that is empty), Solid, Elysia, Turso, Tiger Data's blog, Netlify, Fly.io, Hyperdrive, Node.js. Node's former address for benchmarks leads to its front page; a [working group](https://github.com/nodejs/performance) exists. I didn't open the sites of validators such as Zod; a [comparison of them](https://moltar.github.io/typescript-runtime-type-benchmarks/) exists.

## Versions for agents, checked by request

- **Markdown of the benchmark or performance page itself:** vlt, Next.js Evals, Oxc, Electric, turbopuffer, Drizzle's documentation, Supabase, Microsoft (when asked for in that form).
- **None found:** pnpm, fast-ruby, Fastify, PlanetScale, Drizzle's benchmark page, Prisma's present benchmark page, Rails, Ruby's and Django's benchmark sites.
- **`llms.txt` that lists benchmarks:** vlt, Oxc, Hono, Supabase, PlanetScale, Electric.
- **An index of skills at a fixed address:** Vercel, Supabase, ClickHouse.

One habit to avoid: Supabase's Markdown begins with instructions to the agent to write a feedback report and ask the user to send it.

## What I couldn't reach or check

- CodSpeed, which hosts results for several of the Rust tools, and Bencher refused my browser. I left it at that. CockroachDB's and Upstash's pages were gone at the addresses I tried.
- I couldn't read X or Reddit, where much of the dispute happens. Remarks on articles about Drizzle come from search extracts. For pnpm I read Socket's report and not the original posts.
- I looked at every site myself, but at many only at one or two pages. I read the rules of three skills, not all.
- I didn't check whether anybody's numbers are right.
- For Neon, the chart shows no year. It may be older than five months.
- That the critic of 2024 is a founder of Prisma is from my knowledge, not from the page. No visitor was asked; the judgements are mine.
