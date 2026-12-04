# Spec Delta

## ADDED Requirements

### Requirement: Topology content update

The client MUST update an exact topology through `PATCH /rest/v1/topologies/{id}` with only a parsed document object under `file`.
It MUST encode the ID as one path segment and reject empty IDs and path dot segments.
It MUST reject a missing, null, array, or nonobject document before sending a request.

#### Scenario: Update a saved document

- WHEN the caller updates ID `topology/one` with a document object
- THEN the client sends one PATCH to `/rest/v1/topologies/topology%2Fone` with JSON body `{ "file": <document> }`
- AND it preserves nested values, array order, and unknown document fields
- AND it sends no metadata, diagram, or lab changes

#### Scenario: Reject invalid input

- WHEN the caller supplies an invalid ID or a missing, null, array, string, numeric, or boolean document
- THEN the client rejects the input before sending a request

#### Scenario: Accept an object for server validation

- WHEN the caller supplies `{ "nodes": [] }` as the document
- THEN the client sends that object without claiming that local shape validation proves ACT accepts its contents

### Requirement: Explicit update completion

Topology updates MUST return ACT's resource, operation, or empty response unchanged without automatic reads or polling.
The client MUST preserve failed operation results for explicit inspection.
It MUST NOT treat HTTP acceptance or operation completion alone as successful storage.

#### Scenario: Accepted update awaits validation

- WHEN PATCH returns HTTP 200 with a pending operation
- THEN the client returns that operation unchanged without a topology GET or operation GET
- AND the caller can use existing operation methods to observe completion

#### Scenario: Invalid contents fail after acceptance

- WHEN an accepted update later completes with `status: "Failed"` and a nested validation result
- THEN operation retrieval and waiting return that failure and the complete nested result unchanged
- AND the nested `error_code: 500` does not become the PATCH HTTP status

#### Scenario: Update outcome is uncertain

- WHEN an update times out or the caller cancels it after submission
- THEN the client reports the request failure without retrying the mutation or claiming that ACT discarded it

### Requirement: Topology validation failure diagnostics

The public API MUST provide a helper that recognizes a completed failed topology validation operation and returns its nested result.
It MUST preserve the complete error text and unknown fields without mutating the operation.
It MUST return no diagnostic for unrecognized or malformed records.

#### Scenario: Read the full topology failure

- WHEN a completed operation has case-insensitive status `Failed` and an object result with `schema_type: "error"`
- AND that result has `operation: "validate_topology_definition"` and a nonempty string `error`
- THEN the helper returns that result with typed `schema_type`, `operation`, and `error` fields
- AND it preserves `error_code`, `schema_version`, and any unknown fields unchanged

#### Scenario: Preserve all reported issues

- WHEN the error text contains multiple lines with node and field labels such as `probe1:instance_type` and `probe1:ip_addr`
- THEN the helper returns every line, label, and invalid value unchanged
- AND it does not invent a structured issue list, line number, or column number from the message

#### Scenario: Unsupported operation remains available

- WHEN an operation is pending, successful, unrelated, or missing a required diagnostic field
- THEN the helper returns no diagnostic without throwing
- AND the original operation remains available for the caller's fallback message

### Requirement: REST validation boundary

The client MUST NOT expose topology updates as a validation-only operation.
Its public documentation MUST explain that no supported standalone REST validator appears in the pinned API reference.
It MUST distinguish local object validation, HTTP request validation, and later ACT topology validation.

#### Scenario: Consumer needs validation before saving

- WHEN a consumer reads the topology update contract
- THEN the documentation explains that valid PATCH input changes the saved topology
- AND it identifies private UI validation as outside the REST contract
- AND it directs consumers to preserve drafts and show complete diagnostics when a save fails
