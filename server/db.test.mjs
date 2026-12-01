import test from 'node:test';
import assert from 'node:assert/strict';
import { createSerializedTransaction } from './utils/dbTransaction.js';

test('1. dbTransaction wraps bulk inserts in a single BEGIN IMMEDIATE ... COMMIT', async () => {
  const log = [];
  let nextId = 1;
  const mockRun = async (sql, params = []) => {
    log.push({ sql, params });
    if (sql.startsWith('INSERT')) return { lastID: nextId++, changes: 1 };
    return { lastID: 0, changes: 0 };
  };

  const dbTransaction = createSerializedTransaction(mockRun);
  const ids = await dbTransaction(async (txRun) => {
    const out = [];
    for (const label of ['alpha', 'beta', 'gamma']) {
      const r = await txRun('INSERT INTO qa_pairs (question) VALUES (?)', [label]);
      out.push(r.lastID);
    }
    return out;
  });

  assert.deepEqual(ids, [1, 2, 3]);
  assert.equal(log[0].sql, 'BEGIN IMMEDIATE');
  assert.equal(log[log.length - 1].sql, 'COMMIT');
  assert.equal(log.filter((e) => e.sql === 'BEGIN IMMEDIATE').length, 1);
  assert.equal(log.filter((e) => e.sql === 'COMMIT').length, 1);
});

test('2. dbTransaction executes ROLLBACK on error and recovers queue for subsequent transactions', async () => {
  const log = [];
  const mockRun = async (sql) => {
    log.push(sql);
    if (sql === 'INSERT FAIL') throw new Error('UNIQUE constraint failed');
    return { lastID: 1, changes: 1 };
  };

  const dbTransaction = createSerializedTransaction(mockRun);
  await assert.rejects(
    () => dbTransaction(async (txRun) => {
      await txRun('INSERT OK');
      await txRun('INSERT FAIL');
    }),
    /UNIQUE constraint failed/i
  );

  // Subsequent transaction must still run cleanly
  const ok = await dbTransaction(async (txRun) => {
    await txRun('INSERT AFTER');
    return 'committed';
  });

  assert.equal(ok, 'committed');
  assert.deepEqual(log, [
    'BEGIN IMMEDIATE',
    'INSERT OK',
    'INSERT FAIL',
    'ROLLBACK',
    'BEGIN IMMEDIATE',
    'INSERT AFTER',
    'COMMIT',
  ]);
});

test('3. Concurrent dbTransaction calls are strictly serialized without interleaving', async () => {
  const events = [];
  const mockRun = async (sql) => {
    events.push(sql);
    await new Promise((r) => setTimeout(r, 5));
    return { lastID: 1, changes: 1 };
  };

  const dbTransaction = createSerializedTransaction(mockRun);
  await Promise.all([
    dbTransaction(async (txRun) => { await txRun('TX1_STEP'); }),
    dbTransaction(async (txRun) => { await txRun('TX2_STEP'); }),
  ]);

  assert.deepEqual(events, [
    'BEGIN IMMEDIATE',
    'TX1_STEP',
    'COMMIT',
    'BEGIN IMMEDIATE',
    'TX2_STEP',
    'COMMIT',
  ]);
});
