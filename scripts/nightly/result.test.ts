import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exampleResult } from './example.ts';
import { costOfCandidate, namesIn, readResult } from './result.ts';

const change = (edit: (copy: ReturnType<typeof JSON.parse>) => void) => {
  const copy = JSON.parse(JSON.stringify(exampleResult()));
  edit(copy);
  return () => readResult(JSON.stringify(copy));
};

test('a result reads back as it was written', () => {
  assert.deepEqual(readResult(JSON.stringify(exampleResult())), exampleResult());
});

test('the reference comes first of the builds, and the newest build last', () => {
  assert.deepEqual(namesIn(exampleResult()), {
    reference: '8.0.1',
    copy: '8.0.1 (copy)',
    candidate: 'dev',
  });
});

test('what a measured package could have written into the file is refused', () => {
  assert.throws(change((r) => (r.clients[5].version = '8.1.0](https://evil.example)')));
  assert.throws(change((r) => (r.clients[5].commit = '../../evil')));
  assert.throws(change((r) => (r.clients[4].name = '@somebody')));
  assert.throws(change((r) => (r.about.Processor = '<img src=x>')));
  assert.throws(change((r) => (r.date = 'today')));
  assert.throws(change((r) => (r.packages['8.0.1'] = ['x](https://evil.example)'])));
  assert.throws(() => readResult('[]'));
  assert.throws(() => readResult('not JSON'));
});

test('missing and impossible numbers are refused', () => {
  assert.throws(change((r) => delete r.rounds[1].customer.dev));
  assert.throws(change((r) => delete r.rounds[1].checkout));
  assert.throws(change((r) => (r.rounds[0].customer.dev = -1)));
  assert.throws(change((r) => (r.rounds[0].customer.dev = null)));
  assert.throws(change((r) => (r.rounds[0].customer.dev = '12')));
  assert.throws(change((r) => (r.rounds = [])));
});

test('fields that nobody asked for are left out', () => {
  assert.deepEqual(change((r) => (r.surprise = 'x'))(), exampleResult());
});

test('the newest build is held against the mean of the reference and its copy', () => {
  const result = exampleResult({ customer: 2, export: 0.5 });
  const { overall, requests } = costOfCandidate(result);
  assert.equal(requests['customer'], 2);
  assert.ok(Math.abs(overall - 1) < 1e-9);
});
