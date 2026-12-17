import { describe, expect, test } from '@jest/globals';
import { AsyncBatch, BatchOutcomeStatus, runBatch, type BatchOutcome } from '@mzartdev/async-batch';

describe('runBatch()', () => {
  test('creates a batch with the supplied inputs, worker, and options', async () => {
    const batch = runBatch([2, 3], (value) => value * 2, { concurrency: 1 });
    expect(batch).toBeInstanceOf(AsyncBatch);
    await expect(batch.result).resolves.toEqual([
      { status: BatchOutcomeStatus.Fulfilled, value: 4 },
      { status: BatchOutcomeStatus.Fulfilled, value: 6 },
    ] satisfies readonly BatchOutcome<number>[]);
  });
});
