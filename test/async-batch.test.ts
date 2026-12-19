import { setImmediate } from 'node:timers/promises';
import { describe, expect, jest, test } from '@jest/globals';
import {
  AsyncBatch,
  BatchOutcomeStatus,
  BatchStopMode,
  type BatchNotStartedOutcome,
  type BatchOutcome,
  type BatchWorker,
} from '@mzartdev/async-batch';

describe('AsyncBatch', () => {
  describe('constructor', () => {
    test.each([0, -1, 1.5, Infinity, NaN])('rejects invalid concurrency %s', (concurrency) => {
      const worker = jest.fn();
      expect(() => new AsyncBatch([1], worker, { concurrency })).toThrow(RangeError);
      expect(worker).not.toHaveBeenCalled();
    });

    test('takes a snapshot of the inputs', async () => {
      const items = ['first', 'second'];
      const batch = new AsyncBatch(items, (item, { index }) => `${index}:${item}`, { concurrency: 1 });
      items.splice(0, 2, 'replacement');
      batch.start();

      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.Fulfilled, value: '0:first' },
        { status: BatchOutcomeStatus.Fulfilled, value: '1:second' },
      ] satisfies readonly BatchOutcome<string>[]);
    });
  });

  describe('start()', () => {
    test('does not run until explicitly started and retains the report for a later await', async () => {
      const worker = jest.fn((item: number) => item);
      const batch = new AsyncBatch([1], worker, { concurrency: 1 });
      batch.pause();
      batch.resume();

      await setImmediate();
      expect(worker).not.toHaveBeenCalled();

      const { start } = batch;
      start();
      start();

      await setImmediate();
      expect(worker).toHaveBeenCalledTimes(1);
      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.Fulfilled, value: 1 },
      ] satisfies readonly BatchOutcome<number>[]);
    });

    test.each(['stop', 'abort'] as const)('cannot start a batch closed by %s before starting', async (close) => {
      const worker = jest.fn();
      const batch = new AsyncBatch([1], worker, { concurrency: 1 });
      batch[close]();
      batch.start();

      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.NotStarted },
      ] satisfies readonly BatchOutcome<never>[]);
      expect(worker).not.toHaveBeenCalled();
    });
  });

  describe('pause() and resume()', () => {
    test('let active work settle before starting the next task on resume', async () => {
      const first = Promise.withResolvers<number>();
      const started = Promise.withResolvers<void>();
      const worker = jest.fn((item: number) => {
        if (item === 0) {
          started.resolve();
          return first.promise;
        }
        return item;
      });
      const batch = new AsyncBatch([0, 1], worker, { concurrency: 1 });
      batch.start();

      await started.promise;
      batch.pause();
      first.resolve(0);
      await setImmediate();
      expect(worker).toHaveBeenCalledTimes(1);

      batch.resume();
      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.Fulfilled, value: 0 },
        { status: BatchOutcomeStatus.Fulfilled, value: 1 },
      ] satisfies readonly BatchOutcome<number>[]);
    });

    test('prevent the first task from starting until resumed', async () => {
      const worker = jest.fn((item: number) => item);
      const batch = new AsyncBatch([1], worker, { concurrency: 1 });
      batch.start();
      batch.pause();
      batch.start();

      await setImmediate();
      expect(worker).not.toHaveBeenCalled();

      batch.resume();
      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.Fulfilled, value: 1 },
      ] satisfies readonly BatchOutcome<number>[]);
    });
  });

  describe('stop()', () => {
    test('rejects an unsupported mode and lists the supported values', () => {
      const { stop } = new AsyncBatch([1], (item) => item, { concurrency: 1 });
      expect(() => {
        // @ts-expect-error Exercise invalid input from a JavaScript caller.
        stop({ mode: 'invalid' });
      }).toThrow(new RangeError('stop mode must be one of: drain, abort'));
    });

    test('a worker can request cancellation before another worker starts', async () => {
      const worker = jest.fn<BatchWorker<number, never>>((_, { signal, stop }) => {
        stop({ mode: BatchStopMode.Abort });
        signal.throwIfAborted();
        throw new Error('Expected the worker signal to be aborted');
      });
      const batch = new AsyncBatch([1, 2], worker, { concurrency: 2 });
      batch.start();

      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.Rejected, reason: expect.objectContaining({ name: 'AbortError' }) },
        { status: BatchOutcomeStatus.NotStarted },
      ]);
      expect(worker).toHaveBeenCalledTimes(1);
    });

    test('a worker can stop new starts without aborting itself or another active worker', async () => {
      const secondStarted = Promise.withResolvers<void>();
      const worker = jest.fn<BatchWorker<number, boolean>>(async (item, { signal, stop }) => {
        if (item === 1) {
          await secondStarted.promise;
          stop();
        } else if (item === 2) {
          secondStarted.resolve();
          await setImmediate();
        }
        return signal.aborted;
      });
      const batch = new AsyncBatch([1, 2, 3], worker, { concurrency: 2 });
      batch.start();

      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.Fulfilled, value: false },
        { status: BatchOutcomeStatus.Fulfilled, value: false },
        { status: BatchOutcomeStatus.NotStarted },
      ] satisfies readonly BatchOutcome<boolean>[]);
      expect(worker).toHaveBeenCalledTimes(2);
    });

    test('drains four active tasks and reports every input in order without starting more', async () => {
      const items = Array.from({ length: 20 }, (_, index) => index);
      const first = Promise.withResolvers<string>();
      const second = Promise.withResolvers<string>();
      const third = Promise.withResolvers<string>();
      const fourth = Promise.withResolvers<string>();
      const gates = [first, second, third, fourth];
      const firstWave = Promise.withResolvers<void>();
      const worker = jest.fn((item: number) => {
        const gate = gates[item];
        if (!gate) {
          throw new Error(`Unexpected worker start for item ${item}`);
        }
        if (item === 3) {
          firstWave.resolve();
        }
        return gate.promise;
      });
      const batch = new AsyncBatch(items, worker, { concurrency: 4 });
      batch.start();

      await firstWave.promise;
      batch.stop();
      batch.resume();

      const failure = new Error('second task failed');
      fourth.resolve('fourth');
      second.reject(failure);
      third.resolve('third');
      first.resolve('first');

      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.Fulfilled, value: 'first' },
        { status: BatchOutcomeStatus.Rejected, reason: failure },
        { status: BatchOutcomeStatus.Fulfilled, value: 'third' },
        { status: BatchOutcomeStatus.Fulfilled, value: 'fourth' },
        ...Array.from(
          { length: 16 },
          (): BatchNotStartedOutcome => ({ status: BatchOutcomeStatus.NotStarted }),
        ),
      ] satisfies readonly BatchOutcome<string>[]);
      expect(worker.mock.calls.map(([item]) => item)).toEqual([0, 1, 2, 3]);
    });

    test('can prevent the first task from starting', async () => {
      const worker = jest.fn();
      const batch = new AsyncBatch([1], worker, { concurrency: 1 });
      batch.start();
      batch.stop();
      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.NotStarted },
      ] satisfies readonly BatchOutcome<never>[]);
      expect(worker).not.toHaveBeenCalled();
    });

    test('can control one instance independently using a detached callback', async () => {
      const worker = jest.fn((item: number) => item);
      const first = new AsyncBatch([1], worker, { concurrency: 1 });
      const second = new AsyncBatch([2], worker, { concurrency: 1 });
      first.start();
      second.start();
      const { stop } = first;
      stop();

      await expect(first.result).resolves.toEqual([
        { status: BatchOutcomeStatus.NotStarted },
      ] satisfies readonly BatchOutcome<number>[]);
      await expect(second.result).resolves.toEqual([
        { status: BatchOutcomeStatus.Fulfilled, value: 2 },
      ] satisfies readonly BatchOutcome<number>[]);
      expect(worker).toHaveBeenCalledTimes(1);
    });
  });

  describe('abort()', () => {
    test('signals active work but waits for a worker that ignores the signal', async () => {
      const ignored = Promise.withResolvers<string>();
      const started = Promise.withResolvers<void>();
      const worker = jest.fn<BatchWorker<string, string>>((item, { signal }) => {
        if (item === 'cooperative') {
          return new Promise<string>((_, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason), { once: true });
          });
        }
        started.resolve();
        return ignored.promise;
      });
      const batch = new AsyncBatch(['cooperative', 'ignores abort', 'queued'], worker, { concurrency: 2 });
      batch.start();
      const onResult = jest.fn();
      void batch.result.then(onResult);

      await started.promise;
      const reason = new Error('user cancelled');
      batch.abort(reason);
      await setImmediate();
      expect(onResult).not.toHaveBeenCalled();

      ignored.resolve('completed');
      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.Rejected, reason },
        { status: BatchOutcomeStatus.Fulfilled, value: 'completed' },
        { status: BatchOutcomeStatus.NotStarted },
      ] satisfies readonly BatchOutcome<string>[]);
      expect(worker).toHaveBeenCalledTimes(2);
    });

    test('can signal an active worker after stop', async () => {
      const started = Promise.withResolvers<void>();
      const worker = jest.fn<BatchWorker<number, never>>((_, { signal }) => {
        started.resolve();
        return new Promise<never>((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      });
      const batch = new AsyncBatch([1, 2], worker, { concurrency: 1 });
      batch.start();

      await started.promise;
      batch.stop();
      const reason = new Error('stop waiting for the active task');
      batch.abort(reason);

      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.Rejected, reason },
        { status: BatchOutcomeStatus.NotStarted },
      ] satisfies readonly BatchOutcome<never>[]);
      expect(worker).toHaveBeenCalledTimes(1);
    });
  });

  describe('result', () => {
    test('includes synchronous worker errors without preventing subsequent work', async () => {
      const reason = new Error('failed synchronously');
      const batch = new AsyncBatch(['bad', 'good'], (item) => {
        if (item === 'bad') {
          throw reason;
        }
        return item;
      }, { concurrency: 1 });
      batch.start();

      await expect(batch.result).resolves.toEqual([
        { status: BatchOutcomeStatus.Rejected, reason },
        { status: BatchOutcomeStatus.Fulfilled, value: 'good' },
      ] satisfies readonly BatchOutcome<string>[]);
    });

    test('controls do not restart a finished batch or abort its signal', async () => {
      const batch = new AsyncBatch([1], (_, { signal }) => signal, { concurrency: 1 });
      batch.start();
      const [outcome] = await batch.result;
      if (outcome?.status !== BatchOutcomeStatus.Fulfilled) {
        throw new Error('Expected the batch to return a fulfilled outcome');
      }
      const onAbort = jest.fn();
      outcome.value.addEventListener('abort', onAbort);

      batch.pause();
      batch.resume();
      batch.stop();
      batch.stop({ mode: BatchStopMode.Abort });
      batch.abort();

      expect(onAbort).not.toHaveBeenCalled();
    });
  });
});
