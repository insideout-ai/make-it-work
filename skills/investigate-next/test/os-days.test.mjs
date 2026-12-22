import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayIndices, countPerDay } from '../lib/os-days.mjs';

test('dayIndices walks back from the date in the index name', () => {
  assert.deepEqual(dayIndices('qa-logs-2026-11-02', 4), [
    ['2026-10-30', 'qa-logs-2026-10-30'],
    ['2026-10-31', 'qa-logs-2026-10-31'],
    ['2026-11-01', 'qa-logs-2026-11-01'],
    ['2026-11-02', 'qa-logs-2026-11-02'],
  ]);
});

test('dayIndices refuses an index without a date, and more than 31 days', () => {
  assert.throws(() => dayIndices('qa-logs', 3), /YYYY-MM-DD/);
  assert.throws(() => dayIndices('qa-logs-2026-11-02', 0), /1 to 31/);
  assert.throws(() => dayIndices('qa-logs-2026-11-02', 32), /1 to 31/);
});

test('countPerDay asks every day at once, and keeps a missing day apart from a zero', async () => {
  const asked = [];
  let running = 0;
  let most = 0;
  const client = {
    async count(index, dsl) {
      asked.push([index, dsl]);
      running += 1;
      most = Math.max(most, running);
      await new Promise((resolve) => setTimeout(resolve, 10));
      running -= 1;
      return { 'qa-logs-2026-11-01': 0, 'qa-logs-2026-11-02': 7 }[index] ?? null;
    },
  };
  const dsl = { query: { match_phrase: { message: 'ERROR_X' } } };
  const result = await countPerDay(client, 'qa-logs-2026-11-02', dsl, 3);
  assert.deepEqual(result, { per_day: { '2026-10-31': null, '2026-11-01': 0, '2026-11-02': 7 }, total: 7, missing: ['2026-10-31'] });
  assert.equal(asked.length, 3);
  assert.ok(asked.every(([, sent]) => sent === dsl));
  assert.equal(most, 3, 'the days are asked in parallel');
});
