# Changelog

## [0.2.0]

### Added

- Workers can call `stop()` from `BatchContext` to prevent queued tasks from
  starting while letting active tasks finish.

### Migration note

- If you construct `BatchContext` manually, for example in a test mock, provide
  a `stop` callback. Existing workers that only receive the context do not need
  to change.

## [0.1.0]

### Added

- Initial release with bounded concurrency for finite batches. Use `AsyncBatch`
  for explicit startup or `runBatch()` to start automatically.
- Pause, resume, stop, or cooperatively abort a batch. The report preserves
  input order and distinguishes fulfilled, rejected, and not-started tasks.

[0.2.0]: https://github.com/mzartdev/async-batch/releases/tag/v0.2.0
[0.1.0]: https://github.com/mzartdev/async-batch/releases/tag/v0.1.0
