import { AsyncBatch } from './async-batch.js';
import type { BatchHandle } from './interfaces/batch-handle.interface.js';
import type { BatchOptions } from './interfaces/batch-options.interface.js';
import type { BatchWorker } from './types/batch-worker.type.js';

export { AsyncBatch };
export { BatchOutcomeStatus } from './enums/batch-outcome-status.enum.js';
export { BatchStopMode } from './enums/batch-stop-mode.enum.js';
export type { BatchContext } from './interfaces/batch-context.interface.js';
export type { BatchFulfilledOutcome } from './interfaces/batch-fulfilled-outcome.interface.js';
export type { BatchHandle, BatchOptions, BatchWorker };
export type { BatchNotStartedOutcome } from './interfaces/batch-not-started-outcome.interface.js';
export type { BatchRejectedOutcome } from './interfaces/batch-rejected-outcome.interface.js';
export type { BatchStopOptions } from './interfaces/batch-stop-options.interface.js';
export type { BatchOutcome } from './types/batch-outcome.type.js';

/**
 * Creates a batch and schedules its first workers in a microtask.
 * @throws {RangeError} If `options.concurrency` is not a positive safe integer.
 */
export function runBatch<T, R>(
  items: readonly T[],
  worker: BatchWorker<T, R>,
  options: BatchOptions,
): BatchHandle<R> {
  const batch = new AsyncBatch(items, worker, options);
  batch.start();
  return batch;
}
