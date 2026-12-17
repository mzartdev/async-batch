import type { BatchContext } from '../interfaces/batch-context.interface.js';

export type BatchWorker<T, R> = (item: T, context: BatchContext) => R | PromiseLike<R>;
