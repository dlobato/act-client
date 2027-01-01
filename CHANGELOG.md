# Changelog

## [0.4.0] - 2026-12-31

### Breaking changes

- The CLI refuses to combine `ACT_API_KEY` from the environment with `ACT_URL` from the default `.env`, and exits with status two before any request.
  Otherwise, a `.env` in an untrusted directory could send your key to another server.
  If you export only the key, also export `ACT_URL` or pass `--env-file .env`.

### Added

- Topology content updates through `updateTopology` and `UpdateTopologyRequest`.
- Topology validation errors through `getTopologyValidationFailure` and `TopologyValidationFailure`.
- HTTP 422 details through `ACTError.validationIssues` and `ACTValidationIssue`. Automatic error output still excludes them.
- Plain HTTP tenants on `localhost`, `127.0.0.1`, and `[::1]` for local development. Other hosts still require HTTPS.
- Installation from GitHub `main` without an npm release.

### Fixed

- Lists no longer skip records when a response omits `pageSize` and returns fewer records than requested.
- The CLI no longer crashes when the reader of its output closes early, as `head` can. It logs out and keeps its normal exit status.
- Ctrl-C now cancels the active CLI request, wait, or prompt and logs out before the command ends. An interrupted mutation can still complete in ACT.

## [0.3.0] - 2026-12-04

### Added

- Shared lab-action eligibility through `getLabActionAvailability`, with `allowed`, `blocked`, or `unknown` results and reasons for unavailable actions.
- An explicit `ensureLabRunning` workflow with exact lab, owner, and topology constraints, fresh reads before writes, cancellation, and one total deadline.
- Public lifecycle types and `LabLifecycleError`, with selected progress, operation receipts, submission outcomes, and optional HTTP status.
- A `submitted: true` progress marker after each accepted Deploy or Start request, including responses without an operation receipt.

The workflow submits Deploy and Start at most once each and returns only after a fresh constrained read reports Running.
Existing direct lifecycle methods retain their immediate response behavior.

### Documentation

- Archived eight completed OpenSpec changes and synchronized six main specifications.
- Preserved the pinned API reference, reviewed policy decisions, live observations, and acceptance limits in the archived evidence.

### Known limits

Undeploy from Ready or failure states remains unsupported by the shared policy.
Deployment Failed permits a separate explicit Deploy after the caller makes sure that the topology exists.
The Running workflow stops on failure states without retries, rollback, or automatic cleanup.
Consumer adoption still requires cleanup evidence or a separate review of changes to its failed-state controls.

The [live test record](openspec/changes/archive/2026-12-04-add-lab-lifecycle-policy/live-evidence.md#cleanup-and-remaining-evidence) records a retained Pending test lab despite a completed Delete operation.
Live cancellation and connection replacement remain untested.

## [0.2.0] - 2026-12-01

### Added

- Topology creation and deletion through `createTopology`, `deleteTopology`, and the `topologies create` and `topologies delete` commands.
- Operation waits through `waitForOperation`, `WaitForOperationOptions`, and `operations wait`, with total timeouts, polling intervals, and library cancellation support.
- Device address output through `labs devices <id>`, with selected `hostname` and `internal_ip` fields.

The library returns completed operations with their final status, including failures.
The `operations wait` command exits zero only for a completed operation with status `Completed`, without case sensitivity.
Existing mutation commands still return immediately.

[0.4.0]: https://github.com/dlobato/act-client/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/dlobato/act-client/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/dlobato/act-client/compare/v0.1.2...v0.2.0
