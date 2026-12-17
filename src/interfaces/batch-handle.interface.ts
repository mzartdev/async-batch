import type { BatchOutcome } from '../types/batch-outcome.type.js';

export interface BatchHandle<R> {
  /** Resolves with one outcome per input, in input order, once the batch finishes. */
  readonly result: Promise<readonly BatchOutcome<R>[]>;

  /** Pauses new starts without interrupting active workers. */
  pause(): void;

  /** Resumes a paused batch. Cannot restart a stopped or aborted batch. */
  resume(): void;

  /** Permanently prevents new starts and lets active workers settle. */
  stop(): void;

  /** Stops new starts and signals active workers. The result still waits for them to settle. */
  abort(reason?: unknown): void;
}
