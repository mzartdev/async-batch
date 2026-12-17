import type { BatchOutcomeStatus } from '../enums/batch-outcome-status.enum.js';

export interface BatchFulfilledOutcome<R> {
  readonly status: BatchOutcomeStatus.Fulfilled;
  readonly value: R;
}
