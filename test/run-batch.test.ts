import { describe, expect, test } from '@jest/globals';
import {
  AsyncBatch,
  BatchOutcomeStatus,
  BatchStopMode,
  runBatch,
  type BatchOutcome,
  type BatchStopOptions,
} from '@mzartdev/async-batch';

describe('runBatch()', () => {
  test('creates a batch with the supplied inputs, worker, and options', async () => {
    const batch = runBatch([2, 3], (value) => value * 2, { concurrency: 1 });
    expect(batch).toBeInstanceOf(AsyncBatch);
    await expect(batch.result).resolves.toEqual([
      { status: BatchOutcomeStatus.Fulfilled, value: 4 },
      { status: BatchOutcomeStatus.Fulfilled, value: 6 },
    ] satisfies readonly BatchOutcome<number>[]);
  });

  test.each([
    [{ mode: BatchStopMode.Drain }, false],
    [{ mode: BatchStopMode.Abort }, true],
  ] satisfies [BatchStopOptions, boolean][])('stops scheduling with %j', async (options, aborted) => {
    const started = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const batch = runBatch([1, 2], async (_, { signal }) => {
      started.resolve();
      await release.promise;
      signal.throwIfAborted();
      return 'finished';
    }, { concurrency: 1 });

    await started.promise;
    batch.stop(options);
    release.resolve();

    await expect(batch.result).resolves.toEqual([
      aborted
        ? { status: BatchOutcomeStatus.Rejected, reason: expect.objectContaining({ name: 'AbortError' }) }
        : { status: BatchOutcomeStatus.Fulfilled, value: 'finished' },
      { status: BatchOutcomeStatus.NotStarted },
    ]);
  });
});
