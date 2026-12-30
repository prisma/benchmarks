// Throwaway: node trial/run.ts <experiment> <out folder>
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { createGzip } from 'node:zlib';
import { prepareBuilds, root } from '../scripts/builds.ts';
import { requireAnswers, requireSameData } from '../scripts/check.ts';
import { type Client, prepareReferences, prisma8, type Server, startServer } from '../scripts/clients.ts';
import { openDatabase, resetRows } from '../scripts/database.ts';
import { stopAllAtExit } from '../scripts/processes.ts';
import { ALL_REQUESTS } from '../scripts/requests.ts';
import { main, shuffled } from '../scripts/tools.ts';
import { experiments, type Phase } from './experiments.ts';

const [experimentName = '', out = 'trial/out'] = process.argv.slice(2);
const LOCAL = Boolean(process.env['LOCAL']);
const tool = join(root, 'trial/tool');
const NAME = 'trial-pg';
const IMAGE =
  'docker.io/library/postgres:18.7@sha256:5bf055c7e002b432aea71501b03b09c53097f68e4456a87529efb48637fae579';

await main(async () => {
  const found = experiments[experimentName];
  if (!found) throw new Error(`No experiment ${experimentName}`);
  const config = { rounds: 1, warm: 30, warmConns: 32, serverCores: [0, 1], postgresCores: [2, 3], loadCores: [2, 3], rtt: 1, disk: false, ...found };
  mkdirSync(out, { recursive: true });
  const gzip = createGzip();
  gzip.pipe(createWriteStream(join(out, `${experimentName}.jsonl.gz`)));
  const write = (row: object) => gzip.write(`${JSON.stringify(row)}\n`);

  // PostgreSQL, on a network without delay and one with netem
  const engine = LOCAL ? 'podman' : 'docker';
  const docker = (...args: string[]) => execFileSync(engine, args, { encoding: 'utf8' }).trim();
  const sudo = (...args: string[]) => execFileSync('sudo', args, { encoding: 'utf8' });
  spawnSync(engine, ['rm', '-f', '-v', NAME]);
  stopAllAtExit();
  process.on('exit', () => spawnSync(engine, ['rm', '-f', '-v', NAME]));
  const id = docker(
    'run', '-d', '--rm', '--name', NAME, '--shm-size', '1g',
    ...(LOCAL ? ['-p', '127.0.0.1::5432'] : ['--cpuset-cpus', config.postgresCores.join()]),
    ...(config.disk ? [] : ['--tmpfs', '/var/lib/postgresql:rw,size=3g']),
    '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', IMAGE,
    '-c', 'shared_buffers=1GB', '-c', 'max_connections=400', '-c', 'max_wal_size=8GB', '-c', 'checkpoint_timeout=1h',
    '-c', 'autovacuum=off',
  );
  const addresses: Record<string, string> = {};
  if (LOCAL) {
    addresses['direct'] = docker('port', NAME, '5432/tcp').split('\n')[0] ?? '';
  } else {
    addresses['direct'] = `${docker('inspect', '-f', '{{.NetworkSettings.Networks.bridge.IPAddress}}', NAME)}:5432`;
    spawnSync('docker', ['network', 'rm', 'trialwan']);
    docker('network', 'create', '-o', 'com.docker.network.bridge.name=trialwan', 'trialwan');
    docker('network', 'connect', 'trialwan', NAME);
    addresses['netem'] = `${docker('inspect', '-f', '{{.NetworkSettings.Networks.trialwan.IPAddress}}', NAME)}:5432`;
    sudo('tc', 'qdisc', 'add', 'dev', 'trialwan', 'root', 'netem', 'delay', `${config.rtt}ms`, 'limit', '1000000');
  }
  const proxy = spawn('taskset', ['-c', config.loadCores.join(), tool, 'proxy', '-to', addresses['direct'] ?? '', '-rtt', String(config.rtt)]);
  process.on('exit', () => proxy.kill());
  addresses['proxy'] = String((await once(proxy.stdout, 'data'))[0]).trim();
  const usual = LOCAL ? 'proxy' : 'netem';
  const urlOf = (net: string) => `postgresql://postgres@${addresses[net]}/postgres`;
  const cgroup = `/sys/fs/cgroup/system.slice/docker-${id}.scope`;

  process.env['SHOP_DATABASE_URL'] = urlOf('direct');
  await setTimeout(6000);
  const { client: database } = await openDatabase();
  const reset = async () => {
    await resetRows(database);
    await database.query('checkpoint');
  };

  const builds = await prepareBuilds(['8.0.1']);
  const references = await prepareReferences();
  const known: Client[] = [...references, ...builds.map(prisma8)];
  const expected = await requireSameData(known, database);
  const checked = Object.keys(expected).length;
  console.log(`checked ${checked} answers of each client: equal`);
  const none = { name: 'none', version: '', folder: root, commit: undefined, app: 'none.ts' };

  const rtts = (when: string) => {
    for (const net of Object.keys(addresses)) {
      const r = JSON.parse(execFileSync('taskset', ['-c', config.serverCores.join(), tool, 'rtt', '-addr', addresses[net] ?? '', '-count', '1000', '-gap', '2'], { encoding: 'utf8' }));
      write({ kind: 'rtt', when, net, ...r });
      console.log('rtt', when, net, JSON.stringify(r));
    }
  };
  const about = {
    kind: 'about', experiment: experimentName, config, cpu: cpus()[0]?.model, cores: cpus().length, node: process.version,
    kernel: execFileSync('uname', ['-r'], { encoding: 'utf8' }).trim(),
    lscpu: execFileSync('lscpu', { encoding: 'utf8' }), checked,
    versions: known.map(({ name, version }) => `${name} ${version}`), date: new Date().toISOString(),
  };
  write(about);
  console.log(about.cpu, about.cores, about.kernel);
  rtts('idle');

  // `prisma8|PLANT=0.1|net=proxy`: the client and the variables of its server
  const start = async (spec: string, cores: number[]): Promise<Server> => {
    const [base = '', ...settings] = spec.split('|');
    const name = base.replace('-copy', '');
    const client = name === 'none' ? none : known.find((c) => c.name === (name === 'prisma8' ? '8.0.1' : name));
    if (!client) throw new Error(spec);
    const vars = Object.fromEntries(settings.map((s) => s.split('=')));
    const { net = usual, ...env } = vars;
    Object.assign(process.env, env, { SHOP_DATABASE_URL: urlOf(net) });
    const starting = startServer({ ...client, name: spec }, cores);
    for (const key of Object.keys(env)) delete process.env[key];
    return starting;
  };

  const load = async (servers: Server[], args: Record<string, number | string>) => {
    const flags = Object.entries({
      url: servers.map((s) => s.url).join(), mix: ALL_REQUESTS.join(), pid: servers[0]?.pid ?? 0, cgroup, ...args,
    }).flatMap(([k, v]) => [`-${k}`, String(v)]);
    const child = spawn('taskset', ['-c', config.loadCores.join(), tool, 'load', ...flags], { stdio: ['ignore', 'pipe', 'inherit'] });
    const chunks: Buffer[] = [];
    child.stdout.on('data', (c) => chunks.push(c));
    const [code] = await once(child, 'close');
    if (code !== 0) throw new Error(`load ended with ${code}`);
    return JSON.parse(Buffer.concat(chunks).toString());
  };
  const brief = (r: { Due: number[]; Done: number; Seconds: number; Errors: number; Main: number; Postgres: number; Load: number; Cpus: number[][] }) => {
    const d = r.Due.toSorted((a, b) => a - b);
    const p = (q: number) => ((d[Math.floor(q * (d.length - 1))] ?? 0) / 1000).toFixed(1);
    return `${(r.Done / r.Seconds).toFixed(0)}/s p50 ${p(0.5)} p95 ${p(0.95)} p99 ${p(0.99)} ms | main ${r.Main.toFixed(0)}% pg ${r.Postgres.toFixed(0)}% load ${r.Load.toFixed(0)}% cpus ${r.Cpus.map((c) => c[0]?.toFixed(0)).join('/')} steal ${Math.max(...r.Cpus.map((c) => c[2] ?? 0)).toFixed(1)} err ${r.Errors}`;
  };

  let seed = Math.floor(Math.random() * 1e6);
  for (let round = 0; round < config.rounds; round++) {
    await reset();
    const servers: [string, Server][] = [];
    for (const spec of shuffled(config.clients)) servers.push([spec, await start(spec, config.serverCores)]);
    if (config.warm > 0) {
      for (const pass of [1, 2, 3]) {
        for (const [client, server] of shuffled(servers)) {
          const r = await load([server], { conns: config.warmConns, settle: 0, secs: config.warm / 3, seed: seed++ });
          write({ kind: 'warm', round, pass, client, ...r, Type: undefined, Due: undefined, Svc: undefined });
          if (round === 0) console.log(`warm ${pass} ${client.padEnd(22)} ${brief(r)}`);
        }
        await reset();
      }
    }
    const peak: Record<string, number[]> = {};
    const phases: Phase[] = config.phases;
    for (const [index, phase] of phases.entries()) {
      if (phase.pause) await setTimeout(phase.pause * 1000);
      for (let turn = 0; turn < (phase.turns ?? 1); turn++) {
        const steps = phase.fractions ?? [0];
        for (const fraction of steps) {
          const turnSeed = seed++;
          for (const [position, [client, server]] of shuffled(servers).entries()) {
            const { conns, pace, rate, secs, settle = 1.5 } = phase;
            const mean = (peak[client] ?? []).toSorted((a, b) => a - b)[Math.floor((peak[client]?.length ?? 0) / 2)] ?? 100;
            const args = fraction > 0 ? { rate: mean * fraction } : conns ? { conns, pace: pace ?? 0 } : { rate: rate ?? 0 };
            if (client.includes('GCLOG')) await server.get('gc');
            const r = await load([server], { ...args, settle, secs, seed: turnSeed });
            if (client.includes('GCLOG')) r.gc = await server.get('gc');
            if (phase.kind === 'closed' && !pace) (peak[client] ??= []).push(r.Done / r.Seconds);
            write({ kind: phase.kind, phase: index, round, turn, fraction, position, client, seed: turnSeed, asked: args, ...r });
            console.log(`${round}.${index}.${turn} ${phase.kind} ${JSON.stringify(args).padEnd(28)} ${client.padEnd(22)} ${brief(r)}`);
          }
          if (phase.kind !== 'open' || turn % 2 === 1) await reset();
        }
      }
    }
    if (config.double && round === 0) {
      // Is there room beyond one server? Two processes, one on each of the server's cores, against each alone.
      for (const spec of config.double) {
        const pair = [await start(spec, config.serverCores.slice(0, 1)), await start(spec, config.serverCores.slice(1, 2))];
        for (const some of [pair, pair, pair.slice(0, 1), pair, pair.slice(1), pair, pair.slice(0, 1)]) {
          const r = await load(some, { conns: 32 * some.length, settle: 1.5, secs: 6, seed: seed++ });
          write({ kind: 'double', servers: some.length, client: spec, ...r, Type: undefined, Due: undefined, Svc: undefined });
          console.log(`double ${some.length} ${spec} ${brief(r)}`);
        }
        for (const s of pair) s.stop();
        await reset();
      }
    }
    for (const [client, server] of servers) {
      if (!client.startsWith('none')) await requireAnswers(expected, server, database);
      server.stop();
    }
    console.log(`round ${round + 1}: answers still equal`);
  }
  rtts('end');
  write({ kind: 'end' });
  gzip.end();
  await once(gzip, 'close').catch(() => undefined);
  await setTimeout(500);
  if (!LOCAL) console.log(readFileSync('/proc/loadavg', 'utf8'), sudo('tc', '-s', 'qdisc', 'show', 'dev', 'trialwan'));
});
