import assert from 'node:assert/strict';
import net from 'node:net';
import { type TestContext, test } from 'node:test';
import { longestChainOf, rowsLookedAtIn, startQueryLog } from './query-log.ts';

const sent = (...times: [sentAt: number, answeredAt: number][]) =>
  times.map(([sentAt, answeredAt]) => ({ sql: '', rowsReturned: 0, sentAt, answeredAt }));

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

/** A server that answers each statement with the given messages, and an app that reaches it through a log. */
async function withAnswers(t: TestContext, answers: Record<string, Buffer[]>) {
  const postgres = net.createServer((socket) => {
    let isStarted = false;
    socket.on('data', (data: Buffer) => {
      const sql = data.subarray(5, -1).toString();
      if (isStarted) for (const each of answers[sql] ?? []) socket.write(each);
      isStarted = true;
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
  await new Promise((resolve) => setTimeout(resolve, 20));
  return (sql: string) =>
    log.record(1, async () => {
      app.write(message('Q', `${sql}\0`));
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
}

test('a statement that is never answered ends the counting of its request, and not that of the next', async (t) => {
  const ready = message('Z', 'I');
  const record = await withAnswers(t, {
    all: [message('D'), message('D'), message('C', 'SELECT 2\0'), ready],
    // Only the first rows, because the app asked for no more.
    portion: [message('D'), message('s'), ready],
    'broken plan': [message('N', 'SNOTICE\0Mplan:\n{\0\0'), message('C', 'SELECT 0\0'), ready],
  });
  const shown = async (sql: string) =>
    (await record(sql)).map(({ sql, rowsReturned, plan }) => [sql, rowsReturned, plan]);
  assert.deepEqual(await shown('all'), [['all', 2, undefined]]);
  assert.deepEqual(await shown('portion'), [['portion', 1, undefined]]);
  assert.deepEqual(await shown('broken plan'), [['broken plan', 0, undefined]]);
  await assert.rejects(record('never'), /didn't come within 0\.1 seconds.*: never$/);
});
