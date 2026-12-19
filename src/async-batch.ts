import { BatchOutcomeStatus } from './enums/batch-outcome-status.enum.js';
import { BatchState } from './enums/batch-state.enum.js';
import { BatchStopMode } from './enums/batch-stop-mode.enum.js';
import type { BatchHandle } from './interfaces/batch-handle.interface.js';
import type { BatchOptions } from './interfaces/batch-options.interface.js';
import type { BatchStopOptions } from './interfaces/batch-stop-options.interface.js';
import type { BatchOutcome } from './types/batch-outcome.type.js';
import type { BatchWorker } from './types/batch-worker.type.js';

const BATCH_STOP_MODES = Object.values(BatchStopMode);

/** Prepares a fixed batch with bounded concurrency. Call start() to begin. */
export class AsyncBatch<T, R> implements BatchHandle<R> {
  /** Resolves with one outcome per input, in input order, once the batch finishes. */
  readonly result: Promise<readonly BatchOutcome<R>[]>;
  readonly #worker: BatchWorker<T, R>;
  readonly #concurrency: number;
  readonly #outcomes: BatchOutcome<R>[];
  readonly #pending: ArrayIterator<[number, T]>;
  readonly #controller = new AbortController();
  readonly #resolve: (outcomes: readonly BatchOutcome<R>[]) => void;
  #state = BatchState.Ready;
  #started = 0;
  #active = 0;

  /**
   * Takes a shallow snapshot of the input array.
   * @throws {RangeError} If `concurrency` is not a positive safe integer.
   */
  constructor(items: readonly T[], worker: BatchWorker<T, R>, { concurrency }: BatchOptions) {
    if (!Number.isSafeInteger(concurrency) || concurrency < 1) {
      throw new RangeError('concurrency must be a positive safe integer');
    }

    const inputs = Array.from(items);
    this.#worker = worker;
    this.#concurrency = concurrency;
    this.#outcomes = inputs.map(() => ({ status: BatchOutcomeStatus.NotStarted }));
    this.#pending = inputs.entries();

    const { promise, resolve } = Promise.withResolvers<readonly BatchOutcome<R>[]>();
    this.result = promise;
    this.#resolve = resolve;

    this.start = this.start.bind(this);
    this.pause = this.pause.bind(this);
    this.resume = this.resume.bind(this);
    this.stop = this.stop.bind(this);
    this.abort = this.abort.bind(this);
  }

  /** Schedules the first workers in a microtask. Has no effect after the first start, stop, or abort. */
  start(): void {
    if (this.#state === BatchState.Ready) {
      this.#state = BatchState.Running;
      queueMicrotask(() => this.#pump());
    }
  }

  /** Pauses a started batch without interrupting active workers. */
  pause(): void {
    if (this.#state === BatchState.Running) {
      this.#state = BatchState.Paused;
    }
  }

  /** Resumes a paused batch. Cannot restart a stopped or aborted batch. */
  resume(): void {
    if (this.#state === BatchState.Paused) {
      this.#state = BatchState.Running;
      queueMicrotask(() => this.#pump());
    }
  }

  /**
   * Stops new starts and drains active workers by default, or signals them in abort mode.
   * @throws {RangeError} If `mode` is not a supported stop mode.
   */
  stop({ mode = BatchStopMode.Drain }: BatchStopOptions = {}): void {
    switch (mode) {
      case BatchStopMode.Drain:
        if (this.#state !== BatchState.Finished) {
          this.#state = BatchState.Stopped;
          this.#pump();
        }
        return;
      case BatchStopMode.Abort:
        this.abort();
        return;
      default:
        throw new RangeError(`stop mode must be one of: ${BATCH_STOP_MODES.join(', ')}`);
    }
  }

  /** Stops new starts and signals active workers. The result still waits for them to settle. */
  abort(reason?: unknown): void {
    if (this.#state !== BatchState.Finished) {
      this.#state = BatchState.Stopped;
      this.#controller.abort(reason);
      this.#pump();
    }
  }

  async #execute(item: T, index: number): Promise<BatchOutcome<R>> {
    try {
      const worker = this.#worker;
      const value = await worker(item, { index, signal: this.#controller.signal, stop: this.stop });
      return { status: BatchOutcomeStatus.Fulfilled, value };
    } catch (reason) {
      return { status: BatchOutcomeStatus.Rejected, reason };
    }
  }

  #pump(): void {
    while (this.#state === BatchState.Running && this.#active < this.#concurrency) {
      const next = this.#pending.next();
      if (next.done) {
        break;
      }

      const [index, item] = next.value;
      this.#started++;
      this.#active++;
      void this.#execute(item, index).then((outcome) => {
        this.#outcomes[index] = outcome;
        this.#active--;
        this.#pump();
      });
    }

    if (
      this.#state !== BatchState.Finished &&
      this.#active === 0 &&
      (this.#state === BatchState.Stopped || this.#started === this.#outcomes.length)
    ) {
      this.#state = BatchState.Finished;
      this.#resolve(this.#outcomes);
    }
  }
}
