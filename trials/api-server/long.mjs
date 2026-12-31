// Slow requests at 400/s in the long runs: 300 seconds for each client; and the same from the first 10 s of each turn only
import { mean, pct, rowsOf } from './brief.mjs';
const clients = ['pg', 'pg-copy', 'prisma7', 'prisma8', 'prisma8-copy', 'prisma8|PLANT=0.1'];
const p1 = (x) => `${((x - 1) * 100).toFixed(1)}%`;
const measures = {
  'p50, ms': (d) => pct(d, 0.5), 'mean, ms': (d) => mean(d) / 1000, 'p95, ms': (d) => pct(d, 0.95), 'p99, ms': (d) => pct(d, 0.99), 'p99.9, ms': (d) => pct(d, 0.999),
  'over 50 ms, of 10,000': (d) => (d.filter((x) => x > 50000).length / d.length) * 1e4,
  'mean of the slowest 1%, ms': (d) => mean(d.toSorted((a, b) => b - a).slice(0, Math.ceil(d.length / 100))) / 1000,
};
for (const f of process.argv.slice(2)) {
  const rows = rowsOf(f);
  const model = /Model name:\s*(.*)/.exec(rows[0].lscpu)[1];
  console.log(`\n### ${model}, errors ${rows.reduce((n, r) => n + (r.Errors ?? 0), 0)}, ended ${rows.at(-1).kind === 'end'}`);
  const t = Object.fromEntries(clients.map((c) => { const a = rows.filter((r) => r.kind === 'closed' && r.client === c).map((r) => r.Done / r.Seconds).sort((x, y) => x - y); return [c, (a[5] + a[6]) / 2]; }));
  const p8t = (t.prisma8 + t['prisma8-copy']) / 2;
  console.log('traffic at full load', clients.map((c) => t[c].toFixed(0)).join(' | '), `| P8/pg ${(p8t / ((t.pg + t['pg-copy']) / 2)).toFixed(2)} P7/pg ${(t.prisma7 / ((t.pg + t['pg-copy']) / 2)).toFixed(2)} P8/P7 ${(p8t / t.prisma7).toFixed(2)} copy ${p1(t['prisma8-copy'] / t.prisma8)} pg copy ${p1(t['pg-copy'] / t.pg)} planted ${p1(t['prisma8|PLANT=0.1'] / p8t)}`);
  for (const [window, keep] of [['all 25 s', () => true], ['first 10 s', (at) => at < 11500]]) for (const [name, of] of Object.entries(measures)) {
    const get = (c, round) => of(rows.filter((r) => r.kind === 'open' && r.client === c && (round === undefined || r.round === round)).flatMap((r) => r.Due.filter((_, i) => keep(r.At[i]))));
    const v = Object.fromEntries(clients.map((c) => [c, get(c)]));
    const p8 = (v.prisma8 + v['prisma8-copy']) / 2, pg = (v.pg + v['pg-copy']) / 2;
    console.log(window, name.padEnd(27), clients.map((c) => v[c].toFixed(2)).join(' | '), `| P8/pg ${(p8 / pg).toFixed(2)} P7/pg ${(v.prisma7 / pg).toFixed(2)} P8/P7 ${(p8 / v.prisma7).toFixed(2)} | copy ${p1(v['prisma8-copy'] / v.prisma8)} pg copy ${p1(v['pg-copy'] / v.pg)} planted ${p1(v['prisma8|PLANT=0.1'] / p8)} | by round ${[0, 1, 2].map((n) => p1(get('prisma8-copy', n) / get('prisma8', n))).join(' ')}`);
  }
}
