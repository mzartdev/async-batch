import type { BatchStopMode } from '../enums/batch-stop-mode.enum.js';

export interface BatchStopOptions {
  /** `Drain` (the default) lets active workers finish; `Abort` signals them to cancel. */
  readonly mode?: BatchStopMode;
}
