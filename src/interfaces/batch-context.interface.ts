import type { BatchStopOptions } from './batch-stop-options.interface.js';

export interface BatchContext {
  readonly index: number;
  readonly signal: AbortSignal;
  /** Stops new starts and drains active workers by default, or signals them in abort mode. */
  readonly stop: (options?: BatchStopOptions) => void;
}
