import type { BatchFulfilledOutcome } from '../interfaces/batch-fulfilled-outcome.interface.js';
import type { BatchNotStartedOutcome } from '../interfaces/batch-not-started-outcome.interface.js';
import type { BatchRejectedOutcome } from '../interfaces/batch-rejected-outcome.interface.js';

export type BatchOutcome<R> =
  | BatchFulfilledOutcome<R>
  | BatchRejectedOutcome
  | BatchNotStartedOutcome;
