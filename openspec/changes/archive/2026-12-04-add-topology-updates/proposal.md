# Proposal

## Why

ACTuator [PR #22](https://github.com/dlobato/actuator/pull/22) needs a public contract to save edited topology contents without replacing their identity.
Consumers also need ACT's complete validation feedback so that users can correct invalid documents and request fields.

## What Changes

- Add `ACTClient.updateTopology(id, { file }, options)` and export `UpdateTopologyRequest` for parsed document objects.
- Send one content-only `PATCH /rest/v1/topologies/{id}` and return ACT's response without automatic polling, retries, or lab changes.
- Add `getTopologyValidationFailure(operation)` and its result type to expose the full error from a recognized failed validation operation.
- Preserve multiline messages, node and field labels, and unknown result fields without interpreting message text as a stable grammar.
- Add explicitly accessed `ACTError.validationIssues` for HTTP 422 details, with only `loc`, `msg`, and `type` fields.
- Keep diagnostic contents out of error messages, stacks, default inspection, and JSON serialization.
- Document explicit operation completion, final topology retrieval, uncertain outcomes, and the absence of supported REST validation before an update.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `act-topologies`: Add content updates and a public helper for topology validation failures.
- `act-session`: Add bounded HTTP 422 diagnostics and distinguish explicit diagnostic access from automatic error output.

## Impact

The change affects the client, public types and exports, shared HTTP errors, documentation, and related tests.
It adds no dependencies and preserves existing method return types and operation waiting behavior.
ACTuator retains responsibility for drafts, parsing, user messages, target guards, conflict detection, and refresh scheduling.

The API reference is [Arista-ACT/actrac `api.py`, lines 289–329](https://github.com/Arista-ACT/actrac/blob/9992604a6e65b873e91cbedb84f9fd8298d1b092/actrac/api.py#L289-L329).
The pinned source revision is `9992604a6e65b873e91cbedb84f9fd8298d1b092`.
Live investigation on 2026-12-04 established successful content updates and failed validation operations that preserved saved contents and version.
The design records that evidence and its limits.

The scope excludes metadata changes, diagrams, a CLI update command, YAML parsing, a standalone validator, and private WebSocket calls.
ACT provides no proven atomic conflict guard for this update.
The client cannot promise safe concurrent writes or behavior for deployed labs.
