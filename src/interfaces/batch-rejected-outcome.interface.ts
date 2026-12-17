import type { BatchOutcomeStatus } from '../enums/batch-outcome-status.enum.js';

export interface BatchRejectedOutcome {
  readonly status: BatchOutcomeStatus.Rejected;
  readonly reason: unknown;
}
