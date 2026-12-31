import { pg, make, url } from './base.mjs';
const wrapped = process.argv[2] === 'wrapped';
if (process.argv[2] === 'setup') { const c = new pg.Client({ connectionString: url }); await c.connect(); await c.query(`TRUNCATE "user" CASCADE; INSERT INTO "user" SELECT g, repeat('n', 20) || g FROM generate_series(1,500) g; INSERT INTO post SELECT g, 'title ' || g, 1 + g % 500 FROM generate_series(1,5000) g; ANALYZE`); process.exit(0); }
if (wrapped) { const o = pg.Client.prototype.query; pg.Client.prototype.query = function (...a) { const r = o.apply(this, a); return typeof r?.then === 'function' ? r.then((x) => { globalThis.n = x.rowCount; return x; }) : r; }; }
const db = make({ poolOptions: { max: 1 } }); const U = db.orm.public.User;
const cases = { 'one row': [() => U.first({ id: 7 }), 2500], '50 rows': [() => U.orderBy((u) => u.id.asc()).limit(50).all(), 1200], '500 rows': [() => U.orderBy((u) => u.id.asc()).all(), 250], 'include': [() => U.where({ id: 7 }).include('posts').first(), 1500], 'include, callback': [() => U.where({ id: 7 }).include('posts', (p) => p.where((x) => x.id.gt(1)).orderBy((x) => x.id.asc()).limit(5)).first(), 1500], 'include, count': [() => U.where({ id: 7 }).include('posts', (p) => p.count()).first(), 1500] };
const out = {}; for (const [f, n] of Object.values(cases)) for (let i = 0; i < n / 5; i++) await f();
for (const [k, [f, n]] of Object.entries(cases)) { for (let i = 0; i < n / 5; i++) await f(); const t = process.cpuUsage(); for (let i = 0; i < n; i++) await f(); const u = process.cpuUsage(t); out[k] = (u.user + u.system) / n; }
console.log(JSON.stringify(out)); process.exit(0);
