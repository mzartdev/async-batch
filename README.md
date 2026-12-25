# async-batch

Run a finite batch of async tasks with bounded concurrency. Pause new work,
stop and drain running tasks, or signal cancellation. Get one outcome for every
input, including tasks that never started.

## Install

```sh
npm install @mzartdev/async-batch
```

ES modules only. Supports Node.js 22+ and modern browsers with `AbortController`
and `Promise.withResolvers`. TypeScript declarations are included.

## Usage

Use `runBatch()` to start immediately, or prepare a batch with
`new AsyncBatch()` and call `start()` when you are ready. Either way, use
`batch.result` to wait for the report. You can await it even after the batch
has finished.

### `runBatch()`: process a list of API requests

Use the factory when you want to run a batch without constructing the class
directly. This example fetches at most two records concurrently:

```ts
import { runBatch } from '@mzartdev/async-batch';

const batch = runBatch(
  ['/api/items/1', '/api/items/2', '/api/items/3'],
  async (url, { signal }) => {
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`Request failed: ${response.status}`);
    }
    return response.json();
  },
  { concurrency: 2 },
);

const outcomes = await batch.result;
```

Pass a worker that starts the operation when called. Passing already-started
promises as inputs does not limit those operations.

### `new AsyncBatch()`: start on user confirmation

Use the class when you want to decide exactly when work starts, for example
when a user confirms validation of a fixed list of files.

```ts
import { AsyncBatch } from '@mzartdev/async-batch';

const batch = new AsyncBatch(files, validateFile, { concurrency: 2 });
startButton.onclick = () => batch.start();
pauseButton.onclick = () => batch.pause();
resumeButton.onclick = () => batch.resume();
stopButton.onclick = () => batch.stop();

const outcomes = await batch.result;
```

In this example, `files` is an array and `validateFile` is the application's
worker. No validation starts until the user clicks Start. Stop lets any
active validations finish and reports the remaining files as `NotStarted`.

### When to use it

Use a batch when the input list is known upfront and you want to limit
concurrency or tell which items completed after a stop. If you only need to
wait on promises that are already running, use `Promise.all()` or
`Promise.allSettled()`. If work arrives continuously, use a queue instead.

## Runnable examples

The [async-batch-examples repository](https://github.com/mzartdev/async-batch-examples)
has two runnable Node.js demos that show the difference between `stop()` and
`abort()` with concurrent HTTP requests against a local server.

## Contract

Both `runBatch` and the `AsyncBatch` constructor take an array and a positive safe
integer concurrency limit. Invalid limits throw `RangeError` synchronously.
The runner takes a shallow snapshot of the array. `start()` schedules the
initial work in a microtask, and `runBatch()` calls it for you.

| Operation | Behavior |
| --- | --- |
| `start()` | Starts a prepared `AsyncBatch` once. Has no effect after the first start, stop, or abort. Returns `void`. |
| `pause()` | Prevents new tasks from starting in a started batch. Active tasks continue. |
| `resume()` | Starts scheduling again after a pause. Does not start a prepared batch or restart a stopped one. |
| `stop(options?)` | Permanently prevents new starts. `BatchStopMode.Drain` (the default) lets active tasks settle; `BatchStopMode.Abort` signals them to cancel, just like `abort()`. |
| `abort(reason?)` | Permanently prevents new starts and aborts the shared worker signal. Can also signal active tasks while a stopped batch is draining. |
| `result` | Resolves after all started workers settle and no more can start. A prepared batch stays pending until you start, stop, or abort it. |

Workers receive `{ index, signal, stop }`. Call `stop()` from a worker to stop
starting new tasks without interrupting that worker or others already running.
For example, stop scheduling once a worker finds a match:

```ts
const batch = runBatch(ids, async (id, { signal, stop }) => {
  const item = await loadItem(id, { signal });
  if (matches(item)) stop();
  return item;
}, { concurrency: 4 });

const outcomes = await batch.result;
```

Import `BatchStopMode` from `@mzartdev/async-batch` and call
`stop({ mode: BatchStopMode.Abort })` on the batch handle or in a worker to
request cancellation. Use `abort(reason)` on the handle to supply a custom reason.
Unsupported stop modes throw `RangeError` synchronously.
An abort is cooperative: pass the signal
to an API that supports it, or handle it in the worker. If a worker ignores the
signal, `result` still waits for that worker. Stopping or aborting does not undo
side effects from work already started.

The report contains one entry per input, in input order. Import
`BatchOutcomeStatus` from `@mzartdev/async-batch` to check an entry's `status`:

- `BatchOutcomeStatus.Fulfilled` (`'fulfilled'`): the entry contains `value`.
- `BatchOutcomeStatus.Rejected` (`'rejected'`): the entry contains `reason`,
  including when a worker rejects in response to abort. Worker errors do not
  stop the batch.
- `BatchOutcomeStatus.NotStarted` (`'not-started'`): the worker never started
  because the batch was stopped or aborted.

`BatchOutcome<R>` is the union of `BatchFulfilledOutcome<R>`,
`BatchRejectedOutcome`, and `BatchNotStartedOutcome`. Each interface is also
available from the package root when you need to type a specific variant.

Unlike a general-purpose queue, a batch has a fixed input list. The result is a
complete report, not a promise per enqueued task.

## Development

The class and factory have separate TypeScript Jest suites. `npm test`
type-checks them before running them. Public interfaces use
`*.interface.ts` files in `src/interfaces/`, and type aliases use `*.type.ts`
files in `src/types/`. Both are re-exported from the package root. The
scheduler's internal `BatchState` uses the `*.enum.ts` suffix in `src/enums/`.

```sh
npm ci
npm test
npm run test:consumer
```

CI runs the Jest suite and installs the packed package in a clean consumer
project on Node.js 22 and 24. The npm audit and dependency review block high
and critical findings; lower-severity findings remain visible. CodeQL scans
the source, and Dependabot checks npm and GitHub Actions updates.

See [SECURITY.md](./SECURITY.md) for how to report a vulnerability.

## Maintainer

Maintained by [Mateusz Zastawny](https://github.com/mzartdev) · [MZ Art-Dev](https://mzartdev.com)

## License

[MIT](./LICENSE)
