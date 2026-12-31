// node main.mjs <main.jsonl.gz>...: the numbers of every full run, and how far copies and runs lie apart
import { mean, pct, rowsOf } from './brief.mjs';
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const geo = (a) => Math.exp(mean(a.map(Math.log)));
const SLO = 50;
const due = (rows, rate) => rows.filter((r) => r.kind === 'open' && r.asked.rate === rate).flatMap((r) => r.Due);
const byType = (rows, rate, q) => geo([...Array(10).keys()].map((t) => pct(rows.filter((r) => r.kind === 'open' && r.asked.rate === rate).flatMap((r) => r.Due.filter((_, i) => r.Type[i] === t)), q)));
// The highest rate at which the slowest 1% stay under SLO ms, between the steps of the ladder
function carried(rows) {
  const out = [];
  for (const g of Map.groupBy(rows.filter((r) => r.kind === 'ladder'), (r) => r.round).values()) {
    const steps = g.toSorted((a, b) => a.fraction - b.fraction).map((r) => [r.asked.rate, pct(r.Due, 0.99)]);
    const i = steps.findIndex(([, p]) => p > SLO);
    if (i < 0) out.push(steps.at(-1)[0]);
    else if (i === 0) out.push(steps[0][0]);
    else { const [a, b] = [steps[i - 1], steps[i]]; out.push(a[0] + (b[0] - a[0]) * Math.log(SLO / a[1]) / Math.log(b[1] / a[1])); }
  }
  return median(out);
}
const metrics = {
  'traffic at full load, /s': (r) => median(r.filter((x) => x.kind === 'closed').map((x) => x.Done / x.Seconds)),
  [`traffic with p99 under ${SLO} ms, /s`]: carried,
  'typical (p50) at 100/s, ms': (r) => pct(due(r, 100), 0.5),
  'typical (p50) at 400/s, ms': (r) => pct(due(r, 400), 0.5),
  'typical per request, mean of ten, 400/s': (r) => byType(r, 400, 0.5),
  'p95 at 100/s, ms': (r) => pct(due(r, 100), 0.95),
  'p95 at 400/s, ms': (r) => pct(due(r, 400), 0.95),
  'p99 at 100/s, ms': (r) => pct(due(r, 100), 0.99),
  'p99 at 400/s, ms': (r) => pct(due(r, 400), 0.99),
};
const files = process.argv.slice(2);
const runs = files.map((f) => {
  const rows = rowsOf(f);
  const measured = rows.filter((r) => r.Due);
  return { about: rows[0], rows, by: Map.groupBy(measured, (r) => r.client), rounds: rows[0].config.rounds, errors: measured.reduce((n, r) => n + r.Errors, 0), ended: rows.at(-1).kind === 'end' };
});
runs.forEach((r, i) => {
  const all = r.rows.filter((x) => x.Cpus);
  const lag = r.rows.filter((x) => x.kind === 'open').flatMap((x) => x.Due.map((d, j) => d - x.Svc[j]));
  const full = (c, k) => mean(r.by.get(c).filter((x) => x.kind === 'closed').map(k)).toFixed(0);
  console.log(`run ${i + 1}: ${/neoverse|unknown/i.test(r.about.cpu) ? /Model name:\s*(.*)/.exec(r.about.lscpu)[1] : r.about.cpu}, ended ${r.ended}, errors ${r.errors}, steal max ${Math.max(...all.flatMap((x) => x.Cpus.map((c) => c[2]))).toFixed(1)}%, sent late p50 ${(pct(lag, 0.5) * 1000).toFixed(0)} p99 ${(pct(lag, 0.99) * 1000).toFixed(0)} µs, netem ${r.rows.filter((x) => x.net === 'netem').map((x) => `${x.p50}/${x.p99}`).join(' ')}; full load: ${['pg', 'prisma7', 'prisma8'].map((c) => `${c} node core ${full(c, (x) => x.Cpus[0][0])}% others ${full(c, (x) => (x.Cpus[1][0] + x.Cpus[2][0] + x.Cpus[3][0]) / 3)}%`).join(', ')}`);
});
const clients = ['pg', 'pg-copy', 'prisma7', 'prisma8', 'prisma8-copy', 'prisma8|PLANT=0.1'];
const p1 = (x) => `${((x - 1) * 100).toFixed(1)}%`;
for (const [name, of] of Object.entries(metrics)) {
  console.log(`\n## ${name}\n| run | ${clients.join(' | ')} | P8/pg | P7/pg | P8/P7 | P8 copy | pg copy | planted | copies apart by round (P8; pg) |`);
  console.log(`|${'---|'.repeat(clients.length + 8)}`);
  const cols = [];
  runs.forEach((run, i) => {
    const v = Object.fromEntries(clients.map((c) => [c, of(run.by.get(c))]));
    const pg = (v.pg + v['pg-copy']) / 2, p8 = (v.prisma8 + v['prisma8-copy']) / 2;
    const round = (a, b) => [...Array(run.rounds).keys()].map((n) => { const s = (c) => of(run.by.get(c).filter((x) => x.round === n)); return p1(s(b) / s(a)); }).join(' ');
    const ratios = [p8 / pg, v.prisma7 / pg, p8 / v.prisma7, v['prisma8-copy'] / v.prisma8, v['pg-copy'] / v.pg, v['prisma8|PLANT=0.1'] / p8];
    cols.push(ratios);
    console.log(`| ${i + 1} | ${clients.map((c) => v[c].toFixed(v[c] > 100 ? 0 : 2)).join(' | ')} | ${ratios.slice(0, 3).map((x) => x.toFixed(2)).join(' | ')} | ${ratios.slice(3).map(p1).join(' | ')} | ${round('prisma8', 'prisma8-copy')}; ${round('pg', 'pg-copy')} |`);
  });
  const t = cols[0].map((_, j) => cols.map((c) => c[j]));
  console.log(`runs: P8/pg ${Math.min(...t[0]).toFixed(2)}–${Math.max(...t[0]).toFixed(2)}, P7/pg ${Math.min(...t[1]).toFixed(2)}–${Math.max(...t[1]).toFixed(2)}, P8/P7 ${Math.min(...t[2]).toFixed(2)}–${Math.max(...t[2]).toFixed(2)}; largest copy gap P8 ${Math.max(...t[3].map((x) => Math.abs(x - 1) * 100)).toFixed(1)}% pg ${Math.max(...t[4].map((x) => Math.abs(x - 1) * 100)).toFixed(1)}%; planted ${t[5].map(p1).join(' ')}`);
}
