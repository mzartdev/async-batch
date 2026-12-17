import type { BatchOutcomeStatus } from '../enums/batch-outcome-status.enum.js';

export interface BatchNotStartedOutcome {
  readonly status: BatchOutcomeStatus.NotStarted;
}
