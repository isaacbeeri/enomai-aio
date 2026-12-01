/**
 * Creates a serialized SQLite transaction runner so concurrent callers never
 * interleave BEGIN IMMEDIATE / COMMIT / ROLLBACK on a shared connection handle.
 */
export function createSerializedTransaction(rawRun) {
  let txQueue = Promise.resolve();

  return function dbTransaction(workFn) {
    const next = txQueue.then(async () => {
      await rawRun('BEGIN IMMEDIATE');
      try {
        const result = await workFn(rawRun);
        await rawRun('COMMIT');
        return result;
      } catch (err) {
        await rawRun('ROLLBACK').catch(() => {});
        throw err;
      }
    });
    txQueue = next.catch(() => {});
    return next;
  };
}
