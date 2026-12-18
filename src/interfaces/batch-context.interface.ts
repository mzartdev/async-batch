export interface BatchContext {
  readonly index: number;
  readonly signal: AbortSignal;
  /** Prevents new workers from starting without aborting active workers. */
  readonly stop: () => void;
}
