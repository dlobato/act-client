# Proposal

## Why

An AVD pipeline needs to create a digital twin, run network readiness tests through ANTA, and destroy its ACT resources.
The current CLI lacks topology mutations, operation waiting, and selected device addresses needed for that workflow.

## What Changes

- Add topology creation and deletion to the library and CLI.
- Accept a parsed topology document in the library and a JSON file in the CLI.
- Add explicit operation waiting with a total deadline and cancellation support.
- Add CLI output for created resource IDs and device addresses without exposing nested credentials.
- Extend offline tests and document the new library methods and CLI commands.

Existing mutation commands will continue to return immediately.
Consuming projects will own AVD generation, eAPI deployment, ANTA, report conversion, and resource cleanup.
Topology updates, diagrams, CloudVision, persistent labs, service nodes, automatic mutation retries, and pipeline orchestration remain outside this change.

## Capabilities

### New Capabilities

- `act-topologies`: Add topology creation and deletion to the existing retrieval behavior.
- `act-operations`: Add explicit waiting while preserving individual operation reads.
- `act-cli`: Add topology mutations, explicit operation waiting, and selected device addresses.

These paths match the existing change specifications.
The project currently has no main specifications under `openspec/specs/`, so this proposal lists the additional requirements as new capabilities.
Earlier change artifacts will remain unchanged.

### Modified Capabilities

None. No main specifications exist yet.

## Impact

The implementation will extend `src/index.ts`, `src/cli-command.ts`, the related tests, and `README.md`.
The library exports will include the topology request type and operation wait parameters.
The package will retain its current dependencies and Node.js requirement.
The CLI will accept JSON. Callers will convert YAML before using the client or CLI.

The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
The proposal uses its topology creation, topology deletion, and operation polling contracts.
Its topology creation request contains JSON fields `name`, `description`, and `file`.

This change will not modify consuming projects or contact an ACT tenant during normal tests.
