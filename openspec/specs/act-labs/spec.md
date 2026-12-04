# act-labs Specification

## Purpose

Let callers manage ACT lab records and request deployment actions through the same contracts as actrac.

## Requirements

### Requirement: Lab retrieval

The client MUST retrieve labs from `GET /rest/v1/labs` and individual labs from `GET /rest/v1/labs/{id}`.
List requests MUST support `name`, `user`, `topology_definition`, and numeric `state` filters.

#### Scenario: Ready state filter

- WHEN the caller filters labs by state zero
- THEN the client sends `state=0` and returns the paginated results

### Requirement: Lab record mutations

The client MUST create labs with `name`, `description`, and `topology_definition`, update their name or description, and delete labs by ID.
Updates MUST preserve explicit empty descriptions and omit fields that the caller does not supply.

#### Scenario: Clear a description

- WHEN the caller updates a lab with an empty description and omits its name
- THEN the client sends `PATCH /rest/v1/labs/{id}` with only `description: ""`

#### Scenario: Create a lab

- WHEN the caller supplies a name and topology definition
- THEN the client posts them to `/rest/v1/labs` with a default empty description

### Requirement: Lab deployment actions

The client MUST support `deploy`, `undeploy`, `start`, and `stop` through `POST /rest/v1/labs/{id}/{action}`.
It MUST return the server response without waiting for operation completion.

#### Scenario: Request deployment

- WHEN the caller deploys a lab
- THEN the client sends one deployment request and returns the response without polling

### Requirement: Resource identifier safety

The client MUST reject empty resource IDs and encode IDs as single URL path segments.
Invalid required lab names and topology definitions MUST fail before a mutation request.

#### Scenario: ID contains a separator

- WHEN a lab ID contains a slash
- THEN the client encodes the slash instead of treating it as an API path separator
