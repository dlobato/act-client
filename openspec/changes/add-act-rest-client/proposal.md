# Proposal

## Why

A future VS Code side panel needs a reusable TypeScript client to manage ACT labs.
The client will provide the API behavior that the interface needs.

## What Changes

- Exchange an API key for a bearer token, return available session identity and expiration, and support logout.
- List and inspect labs for the side panel.
- List and inspect existing topologies so users can select one when they create a lab.
- Create labs, update their name or description, and delete them.
- Deploy, undeploy, start, and stop labs, then expose operation status for interface refreshes.
- Add pagination, request timeouts, cancellation, explicit failures, and offline HTTP contract tests.

The client remains independent of VS Code.
The extension will own the interface, credential storage, confirmation prompts, and refresh scheduling.
It will use the returned session identity to filter labs and topologies to the current user by default.
The client will preserve explicit caller filters and allow unfiltered lists.
Topology editing, diagram uploads, node version discovery, user administration, and API key administration remain outside this change.
Automatic retries, automatic polling, and YAML parsing also remain outside this change.

## Capabilities

### New Capabilities

- `act-session`: Authentication, HTTPS requests, timeouts, cancellation, response handling, and pagination.
- `act-labs`: Lab records and deployment actions.
- `act-topologies`: Existing topology lists and details for lab creation.
- `act-operations`: Individual operation status for interface refreshes.

### Modified Capabilities

None. The package currently exports no client behavior.

## Impact

The change adds source modules and offline tests to `@dlobato/act-client`.
It uses native Node.js HTTP features and adds no runtime dependencies.
No ACT tenant, credential, or deployed lab changes during implementation tests.

The API reference is [actrac revision 9992604](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092), version 2.1.0.
The reference defines request contracts but does not define complete response schemas.
Authorized exploration on 2026-12-01 exercised authentication, pagination, and sample retrieval at `https://ce.act.arista.com/`.
The exploration changed no lab or topology resources.
Lab mutations and failed-operation responses remain untested.
