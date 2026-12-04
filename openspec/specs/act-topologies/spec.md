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
