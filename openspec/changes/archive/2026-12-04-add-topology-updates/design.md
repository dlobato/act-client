# Design

## Context

See [proposal.md](proposal.md) for the consumer need and API source revision.
The client already creates, retrieves, and deletes topologies.
Its request layer currently discards every unsuccessful HTTP response body.
Its operation methods preserve nested results and return completed failures without throwing.

### Evidence from 2026-12-04

The reference is Arista-ACT/actrac revision `9992604a6e65b873e91cbedb84f9fd8298d1b092`.
Its [`update_topology`](https://github.com/Arista-ACT/actrac/blob/9992604a6e65b873e91cbedb84f9fd8298d1b092/actrac/api.py#L289-L329) sends a parsed object under `file` to `PATCH /rest/v1/topologies/{id}`.
It supports additional fields, but this proposal exposes only document updates.

Disposable live resources established these results:

| Probe                                  | Observed result                                                                               | Contract consequence                                |
| -------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Valid content update                   | ID, pathname, creator, name, and description stayed unchanged. Version increased.             | Update the existing resource through PATCH.         |
| Read after update                      | Document values matched. Object key order changed.                                            | Compare objects by value and preserve array order.  |
| Invalid topology contents              | HTTP 200 returned a pending operation. Its final status was `Failed`.                         | Acceptance does not prove a successful save.        |
| Read after invalid update              | Both invalid probes preserved the saved document, identity, and version.                      | Report validation failure and retain the draft.     |
| Invalid request field type             | HTTP 422 contained structured details.                                                        | Expose selected request diagnostics.                |
| Conditional request                    | No ETag or Last-Modified appeared. A deliberately incorrect If-Match still allowed an update. | Do not claim an atomic conflict guard.              |
| Reference from an undeployed Ready lab | The topology update succeeded.                                                                | Do not infer that every reference blocks an update. |
| Reference count after lab deletion     | `ref_count` remained one while matching lab queries returned zero.                            | Do not use this field alone as a dependency guard.  |

The investigation removed its disposable topologies and lab and established their absence.
It did not test deployed labs, running labs, or subsequent deployments.

### Validation boundary

Neither the live OpenAPI document nor actrac exposes a standalone topology validator.
A probe of `POST /rest/v1/topologies/validate` returned HTTP 405 with `{"detail":"Method Not Allowed"}`.
The current UI bundle, `main.4fb1c8d6.js`, uses a separate private workflow for its Validate button.
It uploads a file through `/api/v1/upload?fileName=...` and publishes this message through `/api/v1/wrpc`:

```js
Kz.pub("topology_definition", "validate_topology", {
  file: "/topologies/<filename>",
});
```

The UI shows the returned error text with a copy action.
A successful response can include a warning.
The investigation traced this code without invoking the private call or proving API-key authentication for it.
This workflow does not establish a supported REST contract.

## Goals / Non-Goals

The public contract must let consumers submit contents and identify both request rejection and later topology validation failure.
It must preserve ACT's useful diagnostic text while keeping automatic error output free of response contents.
It must reuse the existing transport and explicit operation methods.

The client will not parse topology YAML or recreate ACT's topology rules locally.
It will not implement an editor, conflict resolution, lab policy, or a private validation transport.
It will not add a combined update-and-wait method.

## Decisions

### 1. Add a content-only request

The proposed public method and type are:

```ts
export interface UpdateTopologyRequest {
  file: ACTRecord;
}

updateTopology(
  id: string,
  input: UpdateTopologyRequest,
  options?: RequestOptions,
): Promise<ACTRecord | undefined>;
```

Reuse `resourcePath`, `isRecord`, and the shared request method in `src/client.ts`.
Reject invalid IDs and nonobject documents before network access.
Send an explicit `{ file: input.file }` body so that extra JavaScript properties cannot change metadata.
Preserve unknown fields inside the document.
An empty object passes local shape validation and remains subject to ACT's rules.

Replacing a topology through delete and create can change its identity and references.
PATCH avoids that replacement.
Exposing every actrac update field adds work that PR #22 does not need.

### 2. Preserve explicit operation handling

A receipt is ACT's acknowledgment of submitted work.
`updateTopology` returns it unchanged and sends no hidden GET requests.
The caller uses `getOperation` or `waitForOperation` to observe the final outcome.
Existing waiting semantics remain unchanged, including completed failures.
Recognize successful completion only when `is_completed === true` and the case-insensitive status is `Completed`.
Require a recognized `operation_resource` receipt with a usable exact ID before polling.

A consumer save sequence uses these steps:

1. Parse the draft into a document object.
2. Apply the consumer's session, target, ownership, and conflict guards.
3. Call `updateTopology` once.
4. Observe a recognized operation until completion through existing methods.
5. If the operation fails, show its diagnostics and preserve the draft.
6. After success, retrieve the exact topology ID and compare its document with the submitted object.
7. Report a saved document only after the final record matches the target and submitted contents.

Compare object members without regard to key order.
Array order remains significant.
An empty, malformed, or unfamiliar response requires refresh and an uncertain-outcome message.
A failed validation result does not require a rollback request.
Timeout and cancellation do not prove that ACT stopped processing the update.

### 3. Add one helper for operation diagnostics

The proposed public additions are:

```ts
export interface TopologyValidationFailure extends ACTRecord {
  schema_type: "error";
  operation: "validate_topology_definition";
  error: string;
}

export function getTopologyValidationFailure(operation: ACTRecord | undefined): TopologyValidationFailure | undefined;
```

Place the small pure helper in `src/topology-validation.ts` and reuse existing object guards.
Recognize only `is_completed === true`, case-insensitive `status === "Failed"`, and a result with the three required typed fields.
Require a nonempty `error` string and return the original result without mutation.
Preserve the original capitalization, whitespace, metadata, and unknown fields.
Optional metadata stays unknown until the caller inspects its type.
Missing metadata must not hide an otherwise usable error message.

The helper returns undefined for malformed, pending, successful, or unrelated operations.
Consumers retain the original operation for a generic fallback.
This helper avoids duplicated shape guards without adding a new exception class or changing operation waiting.

One live failure contained this nested result:

```json
{
  "schema_type": "error",
  "schema_version": "0.1.0",
  "error_code": 500,
  "operation": "validate_topology_definition",
  "error": "The following issues were found with the topology format:\n    Topology key nodes must not be empty"
}
```

The nested `error_code` is an ACT result value, not the HTTP status of PATCH.
The initial PATCH response was HTTP 200.
Another failure contained this complete text:

```text
The following issues were found with the topology format:
    Topology key probe1:instance_type contains a value (codex-invalid-size) that is not allowed
    Topology key probe1:ip_addr contains an invalid value
    Topology key probe1:node_type contains a value (codex-invalid-type) that is not allowed
```

ACT returns these issues as one string.
The helper preserves every line and field reference.
Consumers can show the full message and offer a copy action.
They must treat the text as untrusted data and use text rendering.
The contract does not promise structured topology issues, editor positions, or a stable grammar for colon-separated labels.

### 4. Preserve selected HTTP 422 details

The shared transport currently discards the location of an invalid request field.
Add these public types and an accessor on `ACTError`:

```ts
export interface ACTValidationIssue {
  readonly loc: readonly (string | number)[];
  readonly msg: string;
  readonly type: string;
}

// Accessor on ACTError:
get validationIssues(): readonly ACTValidationIssue[] | undefined;
```

Keep the existing four constructor arguments compatible.
Store selected diagnostics privately and expose them through a nonenumerable prototype getter.
Add an optional final `validationIssues` constructor argument for transport use and retain the existing four arguments.
It must retain only validated copies of the selected fields, even when a caller constructs the error directly.
The getter adds no fields to the default error message, stack, JSON output, or default Node inspection.

For HTTP 422, accept JSON media types `application/json` and `application/*+json`, with optional parameters.
Use a fixed limit of 65,536 received bytes before JSON parsing.
Read the stream incrementally and stop at overflow without copying an oversized chunk into the accumulated body.
Do not trust Content-Length as the sole size limit.
Keep reading under the existing request timeout and cancellation signal.
Cancel or release unfinished bodies on overflow, abort, timeout, or read failure.

Extract entries only from a top-level `detail` array.
Accept entries with an array `loc` of strings or safe integers and nonempty string `msg` and `type` fields.
Copy those three fields without conversion and preserve entry order.
Discard `input`, `ctx`, `url`, other fields, and malformed entries.
Return undefined when no usable entries remain.
Do not retain the parsed body after extraction.

Malformed JSON, unsupported media types, read failures, and oversized bodies retain the ordinary HTTP 422 error.
Actual timeout and cancellation retain their existing error codes.
All other HTTP statuses keep their current behavior and skip diagnostic body reading.
The client adds no retries.

The live malformed request `{ "file": "nodes: []" }` produced this selected issue:

```json
{
  "loc": ["body", "file"],
  "msg": "Input should be a valid dictionary",
  "type": "dict_type"
}
```

`loc` describes the JSON request path, not a YAML line or column.
Current local shape guards prevent this specific invalid request from reaching ACT through `updateTopology`.
The public diagnostics still support server constraints and other HTTP 422 responses through the shared transport.

Raw response attachment exposes arbitrary secrets.
The selected-field approach discards input values and supports useful field messages.
However, even selected messages and location strings can echo sensitive values.
Explicit diagnostic access therefore returns caller-managed sensitive data.
Consumers must keep that data out of telemetry and render it as text.
The `act-session` delta updates the existing protection requirement to make this boundary explicit.

### 5. Keep the integration small

Export the new method's type, diagnostic types, and helper from `src/index.ts`.
Keep existing runtime exports and methods intact.
Update exact export assertions in both `test/public-api.test.mjs` and `test/package.test.mjs`.
Extend strict consumer coverage and README examples, whose TypeScript blocks compile in tests.
Use synthetic diagnostic values in fixtures and add no dependencies.

## Risks / Trade-offs

- Concurrent writes: A fresh read can detect an earlier edit but cannot prevent a write between that read and PATCH.
  Consumers must disclose this limit and preserve drafts.
- Referenced topologies: Only an undeployed Ready lab was tested.
  ACTuator retains its own restrictions, and consumers cannot infer behavior for deployed labs.
- Diagnostic text: ACT can echo invalid values, including secrets.
  Explicit access supports user feedback, while private storage protects automatic error output.
- Unfamiliar server results: Conservative recognition can omit a specialized diagnostic.
  The original operation remains available for fallback handling.
- Body reading: A broken HTTP 422 stream can delay the HTTP error until the request limit.
  The byte limit, request timeout, and cancellation bound that work.
- Validation before save: Public REST support was not found in the pinned reference or live schema.
  Do not use PATCH as a harmless validation probe or depend on private UI calls.

## Migration Plan

This proposal changes no runtime files and performs no release.
Implementation will add the contract without removing existing methods or changing their return types.
Consumers can adopt it after a separately authorized package release.
ACTuator PR #22 requires its own implementation request and dependency update.

If consumers stop using the new contract, existing client operations remain available.
Reverting client code does not undo an accepted server update.
