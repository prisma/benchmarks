import net from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

/** One statement that the app sent, as PostgreSQL's protocol shows it. */
export interface SentStatement {
  readonly sql: string;
  readonly sentAt: number;
  /** When the app got the answer. */
  answeredAt?: number;
  rowsReturned: number;
  /** Of these rows, as PostgreSQL sent them: the values, and a few bytes for each row and each value. */
  bytesReturned: number;
  /** What `auto_explain` says about it. `BEGIN` and `COMMIT` have no plan. */
  plan?: PlanNode;
}

export interface PlanNode {
  readonly 'Node Type': string;
  readonly 'Actual Rows'?: number;
  readonly 'Actual Loops'?: number;
  readonly 'Rows Removed by Filter'?: number;
  readonly 'Rows Removed by Index Recheck'?: number;
  readonly Plans?: readonly PlanNode[];
}

/**
 * Stands between an app and PostgreSQL, and notes each statement. It can hold each answer back for some time:
 * then a statement that needs the answer of another one is sent only after that, and one that doesn't is sent
 * before.
 */
export interface QueryLog {
  /** The address through which an app reaches the same database. */
  through(url: string): string;
  /** Notes what is sent while `use` runs, with each answer held back for so long. */
  record(holdMs: number, use: () => Promise<unknown>): Promise<SentStatement[]>;
  close(): void;
}

/** How long a statement may take to be answered after the app itself has answered. */
const ANSWER_TIMEOUT_MS = 10_000;

const typeOf = (buffer: Buffer) => String.fromCharCode(buffer[0] ?? 0);

/** Cuts a stream into the messages of the protocol. Each has a type, its length, and a body. */
function messagesOf(
  onMessage: (type: string, body: Buffer, whole: Buffer) => void,
  hasStart: boolean,
) {
  let rest: Buffer = Buffer.alloc(0);
  let isStart = hasStart;
  return (chunk: Buffer) => {
    rest = Buffer.concat([rest, chunk]);
    for (;;) {
      // The first message of a connection has no type.
      const header = isStart ? 0 : 1;
      if (rest.length < header + 4) return;
      const length = header + rest.readInt32BE(header);
      if (rest.length < length) return;
      const whole = rest.subarray(0, length);
      rest = rest.subarray(length);
      onMessage(isStart ? '' : typeOf(whole), whole.subarray(header + 4), whole);
      isStart = false;
    }
  };
}

/** The texts at the start of a message, each of which ends with a zero byte. */
function textsIn(body: Buffer, count: number): string[] {
  return body.toString('utf8').split('\0', count);
}

const noticeIn = (body: Buffer) =>
  body
    .toString('utf8')
    .split('\0')
    .find((field) => field.startsWith('M'))
    ?.slice(1) ?? '';

/** What `auto_explain` reports in a notice, if it is one of its own. */
function reportIn(body: Buffer): { sql: string; plan: PlanNode } | undefined {
  const notice = noticeIn(body);
  const start = notice.indexOf('plan:\n');
  if (start < 0) return undefined;
  try {
    const { 'Query Text': sql, Plan: plan } = JSON.parse(notice.slice(start + 6));
    return { sql, plan };
  } catch {
    // Its statement then has no plan, which `countQueries` refuses.
    return undefined;
  }
}

export async function startQueryLog(
  databaseUrl: string,
  timeoutMs = ANSWER_TIMEOUT_MS,
): Promise<QueryLog> {
  const { hostname, port } = new URL(databaseUrl);
  let holdMs = 0;
  let noted: SentStatement[] = [];
  const sockets = new Set<net.Socket>();

  const server = net.createServer((app) => {
    const database = net.connect(Number(port), hostname);
    for (const socket of [app, database]) {
      socket.setNoDelay(true);
      sockets.add(socket);
      socket.on('close', () => {
        sockets.delete(socket);
        app.destroy();
        database.destroy();
      });
      socket.on('error', () => socket.destroy());
    }
    const named = new Map<string, string>();
    const portals = new Map<string, string>();
    /** Sent, and not yet done. PostgreSQL answers in the same order. */
    const waiting: SentStatement[] = [];
    let done: SentStatement[] = [];
    const withoutPlan: SentStatement[] = [];
    const heldBack: (() => void)[] = [];
    const send = (sql: string) => {
      const statement = { sql, sentAt: performance.now(), rowsReturned: 0, bytesReturned: 0 };
      noted.push(statement);
      waiting.push(statement);
      withoutPlan.push(statement);
    };
    app.on(
      'data',
      messagesOf((type, body, whole) => {
        database.write(whole);
        const [first = '', second = ''] = 'PBEQ'.includes(type) && type ? textsIn(body, 2) : [];
        if (type === 'P') named.set(first, second);
        if (type === 'B') portals.set(first, named.get(second) ?? '');
        if (type === 'E') send(portals.get(first) ?? '');
        if (type === 'Q') send(first);
      }, true),
    );
    database.on(
      'data',
      messagesOf((type, body, whole) => {
        if (type === 'N') {
          const report = reportIn(body);
          if (report) {
            const i = withoutPlan.findIndex(({ sql }) => sql === report.sql);
            const [found] = i < 0 ? [] : withoutPlan.splice(0, i + 1).slice(-1);
            if (found) found.plan = report.plan;
            return;
          }
        }
        if (type === 'D' && waiting[0]) {
          waiting[0].rowsReturned++;
          waiting[0].bytesReturned += whole.length;
        }
        // Done, with an error, empty, or with only the first rows, because the app asked for no more.
        if ('CEIs'.includes(type)) done.push(...waiting.splice(0, 1));
        const answered = type === 'Z' ? done : [];
        if (type === 'Z') done = [];
        const copy = Buffer.from(whole);
        const answer = () => {
          for (const each of answered) each.answeredAt = performance.now();
          app.write(copy);
        };
        if (holdMs === 0 && heldBack.length === 0) return answer();
        heldBack.push(answer);
        // Always the oldest, because `holdMs` may have become shorter meanwhile.
        setTimeout(() => heldBack.shift()?.(), holdMs);
      }, false),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  // If an app doesn't start, nobody closes this, and it must not keep the command alive.
  server.unref();
  const { port: ownPort } = server.address() as net.AddressInfo;
  return {
    through: (url) => Object.assign(new URL(url), { host: `127.0.0.1:${ownPort}` }).href,
    async record(ms, use) {
      holdMs = ms;
      const statements: SentStatement[] = [];
      noted = statements;
      try {
        await use();
        const deadline = performance.now() + timeoutMs;
        for (;;) {
          const open = statements.find(({ answeredAt }) => answeredAt === undefined);
          if (open === undefined) return statements;
          if (performance.now() > deadline) {
            throw new Error(
              `Our query log saw no end of the answer to this statement within ${timeoutMs / 1000} seconds. Either PostgreSQL didn't answer, or in a way that the log doesn't know: ${open.sql}`,
            );
          }
          await sleep(1);
        }
      } finally {
        holdMs = 0;
        // What is sent from now on goes into a list that nobody reads.
        noted = [];
      }
    },
    close() {
      server.close();
      for (const socket of sockets) socket.destroy();
    },
  };
}

/** How many statements stand in the longest chain in which each was sent after the one before was answered. */
export function longestChainOf(statements: readonly SentStatement[]): number {
  const lengths: number[] = [];
  for (const { sentAt } of statements) {
    const before = lengths.filter((_, i) => (statements[i]?.answeredAt ?? Infinity) <= sentAt);
    lengths.push(1 + Math.max(0, ...before));
  }
  return Math.max(0, ...lengths);
}

/** The scans that read a table or its index. The others read what these have found. */
const READS_TABLE = /^(Seq|Sample|Index|Index Only|Bitmap Heap|Tid|Tid Range) Scan$/;

/** The rows that the scans of a plan read, those that a filter removed included. */
export function rowsLookedAtIn(node: PlanNode): number {
  const below = (node.Plans ?? []).reduce((sum, each) => sum + rowsLookedAtIn(each), 0);
  if (!READS_TABLE.test(node['Node Type'])) return below;
  // These are averages of all loops.
  const inEachLoop =
    (node['Actual Rows'] ?? 0) +
    (node['Rows Removed by Filter'] ?? 0) +
    (node['Rows Removed by Index Recheck'] ?? 0);
  return below + Math.round(inEachLoop * (node['Actual Loops'] ?? 1));
}
