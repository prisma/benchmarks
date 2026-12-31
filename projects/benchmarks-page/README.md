# Design documents of the Prisma performance site

Each question has one document. If two disagree, the one that stands higher in this table counts, and the other is corrected.

| Document | What it settles |
| --- | --- |
| [brief.md](brief.md) | What the project is for, its goals and its principles |
| [people.md](people.md) | Who the site is for, what they want and what they fear |
| [questions.md](questions.md) | What these people want to know, and what an answer contains |
| [site.md](site.md) | The sections and pages of the site, and what stands on each |
| [spec.md](spec.md) | What we measure, with which tasks and under which conditions |
| [results.md](results.md) | What is stored for each measurement |
| [architecture.md](architecture.md) | How the tests measure it |

Two texts are in work: [page-titles.md](page-titles.md), what each page says and its title, and [front-page.md](front-page.md), the text of the front page.

The site and its tests are built on the branch `performance-site` until they work, and then come to `main`.

The research behind them is in [`trials/`](../../trials).
