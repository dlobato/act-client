# act-topologies Specification

## Purpose

Let callers list and inspect existing ACT topologies when a user creates a lab.

## Requirements

### Requirement: Existing topology retrieval

The client MUST retrieve paginated topologies from `GET /rest/v1/topologies` and individual records from `GET /rest/v1/topologies/{id}`.
List filters MUST support `name`, `created_by`, `topology_pathname`, `diagram_pathname`, and `device_count`.

#### Scenario: Select a topology for lab creation

- WHEN the caller retrieves existing topologies
- THEN the client returns their records and preserves `topology_pathname` for a later lab creation request

#### Scenario: Zero devices

- WHEN the caller filters topologies with device count zero
- THEN the client includes `device_count=0` in the request

### Requirement: Read-only topology access

Topology retrieval MUST NOT create, modify, or delete ACT topologies.

#### Scenario: Refresh the available topologies

- WHEN the caller refreshes the topology list
- THEN the client sends GET requests without topology mutations or diagram uploads

### Requirement: Topology creation

The client MUST create a topology through `POST /rest/v1/topologies` with JSON fields `name`, `description`, and `file`.
The caller MUST provide a nonempty name and a parsed document object.
The client MUST default an omitted description to an empty string and reject a nonstring description.

#### Scenario: Create a generated topology

- WHEN a caller supplies a name and a parsed topology object without a description
- THEN the client sends that document under `file` and an empty description

#### Scenario: Reject invalid creation input

- WHEN the caller supplies an empty name, a null document, an array, or a nonstring description
- THEN the client rejects the input before sending a request

### Requirement: Topology deletion

The client MUST delete a topology through `DELETE /rest/v1/topologies/{id}` with an exact resource ID.
It MUST encode the ID as one path segment and reject empty IDs and path dot segments.
It MUST NOT discover, undeploy, or delete associated labs automatically.

#### Scenario: Delete one temporary topology

- WHEN the caller deletes a topology with ID `topology/one`
- THEN the client sends one DELETE request to `/rest/v1/topologies/topology%2Fone`
- AND it sends no requests for other resources

#### Scenario: ACT rejects a topology that remains in use

- WHEN ACT rejects topology deletion because an associated lab still exists
- THEN the client reports the HTTP failure without attempting lab deletion

### Requirement: Topology mutation request behavior

Topology mutations MUST preserve returned resource or operation fields and return without polling.
They MUST use the existing authentication, HTTPS, timeout, cancellation, and error behavior.
The client MUST send each mutation at most once and MUST NOT log topology documents or response bodies.

#### Scenario: Creation returns an operation

- WHEN ACT accepts topology creation and returns an incomplete operation
- THEN the client returns that operation unchanged without sending operation GET requests

#### Scenario: A creation request times out

- WHEN the timeout expires after the client sends a creation request
- THEN the client reports the timeout without repeating the POST request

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
