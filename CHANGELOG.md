# Changelog

## [0.2.0] - 2026-12-01

### Added

- Topology creation and deletion through `createTopology`, `deleteTopology`, and the `topologies create` and `topologies delete` commands.
- Operation waits through `waitForOperation`, `WaitForOperationOptions`, and `operations wait`, with total timeouts, polling intervals, and library cancellation support.
- Device address output through `labs devices <id>`, with selected `hostname` and `internal_ip` fields.

The library returns completed operations with their final status, including failures.
The `operations wait` command exits zero only for a completed operation with status `Completed`, without case sensitivity.
Existing mutation commands still return immediately.

[0.2.0]: https://github.com/dlobato/act-client/compare/v0.1.2...v0.2.0
