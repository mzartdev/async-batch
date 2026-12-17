export interface BatchOptions {
  /** Maximum number of active workers. Must be a positive safe integer. */
  readonly concurrency: number;
}
