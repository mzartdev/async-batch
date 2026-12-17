export interface BatchContext {
  readonly index: number;
  readonly signal: AbortSignal;
}
