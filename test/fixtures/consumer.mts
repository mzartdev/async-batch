import {
  AsyncBatch,
  BatchOutcomeStatus,
  runBatch,
  type BatchOutcome,
} from '@mzartdev/async-batch';

function assertFulfilled(report: readonly BatchOutcome<number>[], expected: number): void {
  const [outcome] = report;
  if (outcome?.status !== BatchOutcomeStatus.Fulfilled || outcome.value !== expected) {
    throw new Error(`Expected a fulfilled outcome with value ${expected}`);
  }
}

const manual = new AsyncBatch([2], (item) => item * 2, { concurrency: 1 });
manual.start();
assertFulfilled(await manual.result, 4);

const automatic = runBatch([3], (item) => item * 2, { concurrency: 1 });
assertFulfilled(await automatic.result, 6);
