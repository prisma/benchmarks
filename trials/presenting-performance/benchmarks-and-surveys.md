# How respected sites present what they measured

Looked at on 31 December 2026, in Chromium, 1440 and 390 pixels wide. "I infer" marks conclusions that go beyond what I saw. How benchmarks *measure* is in [another report](../other-benchmarks) and isn't repeated here.

## The main findings

### 1. Good openings show data and say what it means

| Site | What a visitor sees first | My judgement |
| --- | --- | --- |
| [Next.js Agent Evals](https://nextjs.org/evals) | Purpose, date, version; then at once a table with bars and error margins | Best model for a vendor that measures its own product. One page, about four screens, calm. But the tasks are private, so nobody can check it |
| [Our World in Data, topic](https://ourworldindata.org/life-expectancy) | "Across the world, people are living longer." Then findings as headlines, each with a chart, then all 66 charts | Best model for going from the whole to a detail |
| [Artificial Analysis](https://artificialanalysis.ai/) | One line, then three bar charts side by side: quality, time, cost | Quick to grasp. Three charts say "it's a trade-off" without a word. Inner pages are very long |
| [DuckDB over time](https://duckdb.org/2024/06/26/benchmarks-over-time.html) | One bold sentence with the result, then the chart | Best opening of an article |
| [Prisma, today](https://benchmarks.prisma.io) | Name, claim, date, three large numbers, a chart | Clear and quick, but the conditions that matter most stand in small type at the end |
| [Can I use](https://caniuse.com) | A sentence to complete: "Can I use ____ ?", then the most searched entries | Best for people who come with a specific question |
| [State of JS 2026](https://2026.stateofjs.com/en-US/) | Dates, number of respondents, logo, an essay. "Start" leads to a page about a T-shirt | Charming, but the first page tells you nothing about JavaScript |
| [js-framework-benchmark](https://krausest.github.io/js-framework-benchmark/) | A slogan and a button, then a table with 222 columns | The guide to reading is good. No finding is ever stated |
| [ClickBench](https://benchmark.clickhouse.com) | Well over a hundred filter buttons. The ranking starts below the first screen | A superb tool for experts, a wall for everybody else |
| [PlanetScale](https://planetscale.com/benchmarks) | Three paragraphs about its tool, then a table with "PlanetScale is up to 2.0× faster" | Sober look, but reads as sales |

### 2. A written finding above each chart does more than any control

State of JS, the Stack Overflow survey, the Web Almanac and Our World in Data all write one to three sentences beside each chart that say what is interesting, including what isn't good for somebody. State of JS notes that Next.js is ["the 5th most-hated"](https://2025.stateofjs.com/en-US/libraries/) while that chart is right below. Stack Overflow uses the same layout throughout: finding on the left, with the question that was asked, chart on the right.

The benchmark sites mostly leave this out. Readers of js-framework-benchmark depend on others to explain it, such as [Ryan Carniato](https://dev.to/ryansolid/making-sense-of-the-js-framework-benchmark-25hl).

### 3. People find their own case in three ways

- **By search or a sentence to complete.** Can I use is the clearest. With a dozen requests, we don't need search on the front page. But people who arrive with a symptom ("timed out") need words that they know, so mistakes should be findable by symptom, too.
- **By leaving out what doesn't concern them.** In ClickBench, each query has a checkbox, and the ranking is worked out again. The [guide](https://benchmark.clickhouse.com/guide/) explains it with an example of two queries. This is the best short explanation of a benchmark that I found. We have no combined score, so we need the guide and not the checkboxes.
- **By how they will use it.** [RTINGS](https://www.rtings.com/monitor/reviews/dell/alienware-aw3423dwf) tests products and gives a verdict for each use: gaming, office, editing. That is close to our "shop with lists, product pages and a checkout".

**None of the benchmark sites I looked at really answers "will *my* app be fast enough?"** The nearest is Supabase, whose [benchmarks](https://supabase.com/docs/guides/realtime/benchmarks) sit in the documentation and describe each scenario by what its users do. They give the numbers, among them a p99 of 213 ms beside a median of 6 ms, and no comparison. So our first question has little prior art. That is an opportunity, and it also means that we have to test it with people instead of copying.

### 4. The way back is usually forgotten

State of JS and the Web Almanac keep a table of contents at the side, with the current place marked, and State of JS adds "previous" and "next". In Can I use and Our World in Data, each item is a page with its own search. Artificial Analysis shows one item among its peers. In ClickBench, a filtered page looks like the whole one, and nothing that I saw leads back.

### 5. Sharing: copy Our World in Data

What I tried:

| Site | Address of a single result | What a posted link shows |
| --- | --- | --- |
| [Our World in Data](https://ourworldindata.org/grapher/life-expectancy?tab=line&country=FRA~BRA) | Contains the visitor's own selection | A picture of **that selection**, with title, definition, source and licence |
| State of JS | One for each chart | A picture of that chart. But only the address from "Share Chart" has it. The one in the browser's address bar shows the logo |
| Next.js Agent Evals | Only the page | The top five results with version and date |
| ClickBench | The full selection, but as a long unreadable string | Always the same general picture |
| js-framework-benchmark | The selection. The address I got was thousands of characters long | No picture |
| Prisma, today | Only the page; no section has an address | "Prisma 8 is ~90% as fast as raw pg", without Prisma 7, date or conditions |

Such links do get used: in discussions on Hacker News, people post [filtered TechEmpower results](https://news.ycombinator.com/item?id=30995082) and [selected Artificial Analysis charts](https://news.ycombinator.com/item?id=50433582) as arguments.

**Links that stay true.** Our World in Data keeps [dated versions](https://archive.ourworldindata.org/20261211-132346/grapher/life-expectancy.html) of its charts. A band on top gives the date and time and leads to the previous and the live version.

The opposite: the Artificial Analysis page of an [older model](https://artificialanalysis.ai/models/claude-opus-4-5) shows "N/A" for its main scores, and the picture for sharing shows four dashes. I infer that figures were there earlier and disappeared when the index changed.

**For machines:** Next.js offers the whole page as [plain text](https://nextjs.org/evals.md), linked in its first line. js-framework-benchmark has an [`llms.txt`](https://krausest.github.io/js-framework-benchmark/llms.txt) that says how to cite it and what not to conclude.

### 6. Bad and uncertain results: best when they need no special treatment

- **In the same chart, by the same rules.** Next.js shows a model that solved 0% of the tasks as an ordinary row, and a release of its own that got 5 points worse, labelled "▼ 5 pts". Between two releases it writes "No change". This is the most convincing honesty I saw, because nobody had to write a confession. One fault: the margins of the two releases overlap (11 to 24% and 7 to 18%), so the "5 pts" may be chance. By our principles, we would have to say so.
- **Uncertainty as a mark, not a paragraph.** Next.js draws the margin on every bar and offers a switch "With 95% CI" for the numbers. It also says that the margins "are wide" because the suite is young. js-framework-benchmark prints ± in every cell, which is precise and unreadable. rustc's [comparison](https://perf.rust-lang.org/compare.html) shows a threshold of significance for each test, which suits its engineers and not our visitors.
- **Notes on doubtful entries.** js-framework-benchmark marks implementations that use shortcuts, and lets you hide each kind. Our "faster option" can work like that: visible, but marked.
- **Missing data shown as missing.** rustc shades in pink the days whose values were filled in.
- **Explaining a setback.** DuckDB asks in its article "What was the slight regression from December 2022 to June 2023?" and answers it.
- **Hiding by distance.** PlanetScale's detail page says plainly that Aurora [equals it](https://planetscale.com/benchmarks/aurora) at reading, about 35,000 queries per second each. The overview only has "up to 1.5× faster". The truth is there, and most won't find it. We must not do this.

### 7. Change over time: few points, and releases on the axis

- Next.js has five releases on the axis, the change written on each line, and the unreleased build dashed.
- rustc's [dashboard](https://perf.rust-lang.org/dashboard.html) shows years of releases in small charts. People [cite it](https://news.ycombinator.com/item?id=50477150) as proof that the compiler got faster.
- DuckDB draws the same data twice: in seconds, and relative to the newest version, so that you can read off how much faster it is than when you last tried it.
- State of JS draws dozens of tools as wandering lines in one chart, and one reader called this kind of chart ["particularly hard to read"](https://news.ycombinator.com/item?id=34335343). I agree.
- **Silence looks like the present.** [speed.yjit.org](https://speed.yjit.org), which now leads to speed.ruby-lang.org, shows results "as of 2026-09-20", over three months old, without a word about it. Newer ones are on [RubyBench](https://rubybench.github.io/).
- RTINGS writes on each review when it was updated, when retested and by which version of its method, and publishes [what changed in the method](https://www.rtings.com/monitor/tests/changelogs/2-1). We need the same as soon as we change a test.

### 8. Method: a line at the result, the rest one click away

The best give three layers: a line of conditions at the result, a short explanation on the same page, and everything else behind links. The Web Almanac has a small menu on each chart: view data, view query, view image. ClickBench links each row to its raw result file.

PlanetScale and Supabase put configuration *before* the first result. That is thorough, and it makes the visitor work before they know why. I would put the line of conditions above the chart and the rest after it.

### 9. Phones: most benchmark sites fail

- **Good:** Our World in Data, Can I use, Next.js. State of JS stacks each row, and stays readable.
- **Bad:** ClickBench cuts off its bars, js-framework-benchmark shows three of 222 columns, and TechEmpower doesn't adapt at all. Drizzle blurs its charts on a phone and prints a message over them that I couldn't read.

Links from chats and social media are opened on phones, I infer. A chart of rows, as recommended above, survives a narrow window. A wide table doesn't.

## What makes people return, quote and criticize

I read a small number of public comments, so these are examples and not a measurement.

**They return and quote** when a site has a fixed address for a recurring question (Can I use), when it comes out regularly (State of JS, each round of TechEmpower), when a selection can be linked, and when it teaches something that stays true. Use The Index, Luke looks dated and is still recommended as ["a great resource"](https://news.ycombinator.com/item?id=39894496), I infer because it explains causes. A single number travels furthest: ["Claude Fable 5.2 scores 65 on Artificial Analysis"](https://news.ycombinator.com/item?id=50431144) was a headline with 280 comments.

**They criticize:**

- **One number for everything.** Nolan Lawson, who admires js-framework-benchmark, warns that readers take it for ["the One True Measure"](https://nolanlawson.com/2024/10/13/the-greatness-and-limitations-of-the-js-framework-benchmark/) of a framework.
- **Defaults that nobody uses.** A reader finds the Artificial Analysis charts "great", and [warns](https://news.ycombinator.com/item?id=50432902) that they show the maximum setting by default, which is "almost never used in practice". What is shown first is what gets quoted. Our present page has the same problem with prepared queries.
- **Charts that exaggerate.** In State of JS 2019, a reader found a difference of 6% drawn [twice as large as one of 5%](https://news.ycombinator.com/item?id=21832602).
- **Who was asked, and by whom.** State of JS has been [attacked for its sample](https://ilikekillnerds.com/2018/11/26/the-state-of-js-survey-is-a-farce-follow-up/). It now publishes how respondents found the survey.
- **Closing the data.** RTINGS now hides scores from visitors without an account; I saw "N/A" in their place and a request to log in. According to search extracts, users resent it.

## Why these sites

- **State of JS, and benchmarks that developers cite:** js-framework-benchmark, ClickBench, TechEmpower, the [Benchmarks Game](https://benchmarksgame-team.pages.debian.net/benchmarksgame/fastest/go-node.html).
- **Vendors that measure themselves,** as we do: Next.js, PlanetScale, Drizzle, Supabase, DuckDB, Ruby's YJIT, rustc, Vitess.
- **Reference works and reports for developers:** Can I use, Web Platform Status, the Web Almanac, the HTTP Archive's technology report, the Stack Overflow survey, Use The Index, Luke, PostgreSQL's ["Don't Do This"](https://wiki.postgresql.org/wiki/Don't_Do_This), whose entries all answer "Why not?" and "When should you?", a good pattern for our mistakes.
- **For a wider public:** Our World in Data, because it is the best at linking and citing single charts, and RTINGS, because it turns laboratory results into advice for a use.
- **Artificial Analysis,** because it is probably the most quoted benchmark site at present (I infer this from Hacker News).

## What I couldn't reach or check

- Cloudflare Radar, LMArena, Bundlephobia, Wirecutter and Examine refused my browser, and I left it at that. The site of ts-orm-benchmark that I guessed didn't exist.
- RTINGS showed no scores without an account. Its criticism and the quotes about sampling in State of JS come from search extracts, except for the comments that I link on Hacker News, which I read there.
- I couldn't read Reddit or X, where many shared charts end up.
- I didn't test how links look inside Slack, X or Discord. I read the preview pictures that the pages announce.
- I found no figures on how many people use, return to or share these sites.
- For State of JS, the front page is that of 2026, but the inner pages that this report describes and pictures are mostly those of 2025, although 2026 was out. Checked afterwards for the page on libraries: 2026 has the same structure, with other findings and figures.
- I tested no sites with users. The judgements are mine.
