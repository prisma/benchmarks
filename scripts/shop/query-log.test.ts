import assert from 'node:assert/strict';
import net from 'node:net';
import { type TestContext, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { longestChainOf, rowsLookedAtIn, startQueryLog } from './query-log.ts';

const sent = (...times: [sentAt: number, answeredAt: number][]) =>
  times.map(([sentAt, answeredAt]) => ({
    sql: '',
    rowsReturned: 0,
    bytesReturned: 0,
    sentAt,
    answeredAt,
  }));

test('the longest chain counts only statements that were sent after the answer before them', () => {
  assert.equal(longestChainOf([]), 0);
  assert.equal(longestChainOf(sent([0, 20], [1, 21], [2, 22])), 1);
  assert.equal(longestChainOf(sent([0, 20], [20, 40], [41, 61])), 3);
  // One, then two side by side, then one that waits for the slower of them.
  assert.equal(longestChainOf(sent([0, 20], [21, 41], [21, 60], [61, 81])), 3);
  // Two chains side by side.
  assert.equal(longestChainOf(sent([0, 20], [1, 50], [21, 41], [42, 62])), 3);
});

test('the rows looked at are those that scans read, also the ones that a filter removed, in each loop', () => {
  const plan = {
    'Node Type': 'Nested Loop',
    ...{ 'Actual Rows': 20, 'Actual Loops': 1 },
    Plans: [
      {
        ...{ 'Node Type': 'Seq Scan', 'Actual Rows': 20, 'Actual Loops': 1 },
        'Rows Removed by Filter': 980,
      },
      { 'Node Type': 'Index Scan', 'Actual Rows': 2.5, 'Actual Loops': 20 },
      {
        ...{ 'Node Type': 'Bitmap Heap Scan', 'Actual Rows': 5, 'Actual Loops': 1 },
        // The heap scan reads the rows that this finds.
        Plans: [{ 'Node Type': 'Bitmap Index Scan', 'Actual Rows': 5, 'Actual Loops': 1 }],
      },
      // Reads again what another scan has read.
      { 'Node Type': 'CTE Scan', 'Actual Rows': 20, 'Actual Loops': 1 },
    ],
  };
  assert.equal(rowsLookedAtIn(plan), 1000 + 50 + 5);
});

const message = (type: string, body = '') => {
  const length = Buffer.alloc(4);
  length.writeInt32BE(4 + Buffer.byteLength(body));
  return Buffer.concat([Buffer.from(type), length, Buffer.from(body)]);
};

/** A PostgreSQL that is none, and an app that reaches it through a query log. `answers` has the messages for each statement. A number among them is a pause in ms. */
async function withAnswers(t: TestContext, answers: Record<string, (Buffer | number)[]>) {
  const postgres = net.createServer((socket) => {
    let isStarted = false;
    socket.on('data', async (data: Buffer) => {
      const sql = data.subarray(5, -1).toString();
      const answer = isStarted ? (answers[sql] ?? []) : [];
      isStarted = true;
      for (const each of answer) {
        if (typeof each === 'number') await sleep(each);
        else socket.write(each);
      }
    });
  });
  await new Promise<void>((resolve) => postgres.listen(0, '127.0.0.1', resolve));
  const { port } = postgres.address() as net.AddressInfo;
  const log = await startQueryLog(`postgresql://127.0.0.1:${port}/shop`, 100);
  const app = net.connect(Number(new URL(log.through('postgresql://a/shop')).port), '127.0.0.1');
  t.after(() => {
    app.destroy();
    log.close();
    postgres.close();
  });
  // The start of a connection has no type.
  app.write(message('', 'start'));
  await sleep(20);
  const ask = (sql: string) => app.write(message('Q', `${sql}\0`));
  return { app, log, ask };
}

test('a statement that is never answered ends the counting of its request, and not that of the next', async (t) => {
  const ready = message('Z', 'I');
  const { log, ask } = await withAnswers(t, {
    all: [message('D'), message('D'), message('C', 'SELECT 2\0'), ready],
    // Only the first rows, because the app asked for no more.
    portion: [message('D'), message('s'), ready],
    'broken plan': [message('N', 'SNOTICE\0Mplan:\n{\0\0'), message('C', 'SELECT 0\0'), ready],
  });
  const record = (sql: string) =>
    log.record(1, async () => {
      ask(sql);
      await sleep(20);
    });
  const shown = async (sql: string) =>
    (await record(sql)).map(({ sql, rowsReturned, bytesReturned, plan }) => [
      ...[sql, rowsReturned, bytesReturned, plan],
    ]);
  assert.deepEqual(await shown('all'), [['all', 2, 10, undefined]]);
  assert.deepEqual(await shown('portion'), [['portion', 1, 5, undefined]]);
  assert.deepEqual(await shown('broken plan'), [['broken plan', 0, 0, undefined]]);
  await assert.rejects(record('never'), /within 0\.1 seconds.*: never$/);
});

test('the app gets the parts of an answer in their order, also if its request failed between them', async (t) => {
  const parts = [message('D', 'first'), message('D', 'second')] as const;
  const { app, log, ask } = await withAnswers(t, { slow: [parts[0], 30, parts[1]] });
  const received: Buffer[] = [];
  app.on('data', (data: Buffer) => received.push(data));
  const failing = log.record(60, async () => {
    ask('slow');
    await sleep(15);
    throw new Error('failed');
  });
  await assert.rejects(failing, /^Error: failed$/);
  await sleep(100);
  assert.equal(Buffer.concat(received).toString(), Buffer.concat(parts).toString());
});
