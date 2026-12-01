# Design

## Context

See [the proposal](proposal.md) for the goal and API source revision.
The current client already provides lab lifecycle requests, topology retrieval, and individual operation reads.
Its request helper owns authentication, JSON transport, timeouts, cancellation, and sanitized errors.
Commander owns CLI parsing, and the CLI selects scalar fields before output.
Existing tests inject `fetch` and use synthetic responses.

The workflow needs `devices.<type>[].hostname` and `internal_ip` for host resolution before eAPI deployment and ANTA.

The pinned actrac source sends parsed topology content as JSON under `file`.
Its polling helper returns when `is_completed` is true.
The CLI wait command will require status `Completed` for a successful exit.

## Goals / Non-Goals

The library will expose direct API behavior and one explicit wait helper.
The CLI will expose the selected fields needed to connect individual commands in a script.
Consuming scripts will own resource tracking and cleanup around their network tools.

The package will not own AVD data, device deployment, ANTA catalogs, or test reports.
It will not add pipeline orchestration, a resource registry service, or a background cleanup service.
See the proposal for the remaining exclusions.

## Decisions

### Topology requests and files

Add `CreateTopologyRequest` with `name`, `file: ACTRecord`, and optional `description`.
Add `createTopology(input, options)` and `deleteTopology(id, options)` to `ACTClient`.
Reuse the existing request helper and resource ID rules.
Require a nonnull object for `file` and reject arrays before sending a request.
Keep topology schema acceptance with ACT instead of duplicating its schema locally.

Add these commands:

| Command                                                                          | Behavior                                               |
| -------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `act topologies create --name <name> --file <path> [--description <text>] --yes` | Read a JSON object and request creation once.          |
| `act topologies delete <id> --yes`                                               | Request deletion of that exact topology once.          |
| `act operations wait <id> [--timeout <seconds>] [--interval <seconds>]`          | Wait for one operation and interpret its final status. |
| `act labs devices <id>`                                                          | Read and select device addresses.                      |

Keep `--json` available for every new command.
Reuse terminal authorization when `--yes` is absent from a mutation.
Classify mutations explicitly so `labs devices` remains a read command.
Make sure that the selected file contains a JSON object before login.
Exclude parser details and file contents from errors.
Library imports will continue to avoid file access.

YAML parsing will remain outside the package.
Callers can use an existing tool such as `yq` to convert generated YAML into JSON.
This avoids a new dependency and keeps the library usable with objects already held by callers.
Diagram upload and topology patch support add no behavior needed by this workflow.

### Explicit waiting

Add `WaitForOperationOptions` that extends `RequestOptions` with `waitTimeoutMs` and `pollIntervalMs`.
Add `waitForOperation(id, options)` without changing `getOperation` or any mutation.
Use defaults of 1,800,000 milliseconds for the total wait and 10,000 milliseconds between incomplete responses.
Require positive finite durations and start the first GET immediately.

Use one elapsed-time deadline for requests and delays.
Pass the remaining time to each request and bound each polling delay by the same deadline.
Reuse the transport's combined caller signal and request timeout for active requests.
Keep `timeoutMs` as the timeout for each request, capped by the remaining total time.
Cancel delays promptly, release timers and listeners, and stop on the first failed GET.
Polling means repeated successful reads of an incomplete operation, not retries of failed requests.

Require boolean `is_completed` and nonempty string `status` during waiting.
Return a completed record unchanged, including a failed operation.
Keep library callers responsible for interpreting terminal status.
Reuse existing `ACTError` codes for timeout, cancellation, malformed responses, and request failures.
The wait helper needs no new operation failure error type.

The CLI will interpret a completed status of `Completed` without case sensitivity as success.
Other terminal statuses and wait errors will produce exit status one.
It will print a selected terminal record before returning an unsuccessful completion status.
Argument errors will remain exit status two.

### Selected pipeline output

For operation waits, select the existing operation fields and scalar `result_id` from `result.id` when present.
Keep the operation ID in `id` so scripts can distinguish the two IDs.
Do not expose the rest of the operation result.
Scripts that use CLI creation commands will require `result_id` before dependent actions.
Deletion waits can succeed without a result resource ID.

The existing `topologies show` command can retrieve `topology_pathname` from the new topology ID.
The existing lab creation command will continue to accept that filename.
No topology ID conversion or new lab creation mode is needed.

For `labs devices`, read the lab through `getLab` and flatten its device arrays.
Select only `hostname` and `internal_ip` from each entry.
Treat unavailable device data and malformed groups or entries as errors before printing any rows.
A valid empty device collection will produce an empty array.
Keep `labs show`, `operations show`, and existing mutation output unchanged.

Device output describes server data and does not establish network reachability.
Before host resolution changes, consuming scripts must require a nonempty collection, safe hostname tokens, and literal IP addresses.
They must reject conflicting mappings and use only the addresses returned for the intended lab.
This prevents host file injection and accidental deployment through unrelated host resolution.

### Validation

Extend the existing fetch-based tests for topology contracts, bounded waits, cancellation, and selected output.
Make sure that credentials never enter selected output or errors.
Run the existing `npm run check` command after implementation.

## Risks / Trade-offs

An unknown creation outcome can leave resources without a received operation ID.
Keep mutations free of automatic retries. Consuming scripts own recovery from uncertain outcomes.

The reference client does not define complete response schemas or every unsuccessful operation status.
Preserve unknown fields in the library and fail CLI waits unless the documented success status matches.
Offline tests do not establish compatibility with a live tenant.

## Migration Plan

Keep all current public methods and command behavior.
Add the new exports and commands without changing the package entry points.
Do not modify consuming projects' pipeline files as part of this change.
Keep this change under `openspec/changes/` until implementation and validation finish.
