# ACT operations

## Purpose

Let the future ACTuator side panel inspect an asynchronous ACT operation and decide when to refresh its status.

## ADDED Requirements

### Requirement: Operation retrieval

The client MUST retrieve an individual operation from `GET /rest/v1/operations/{id}`.
It MUST preserve the server's operation fields.

#### Scenario: Incomplete operation

- WHEN ACT returns an operation with `is_completed: false`
- THEN the caller receives that value without the client waiting for completion

### Requirement: Operation result transparency

The client MUST preserve completion and status fields without treating completion alone as success.

#### Scenario: Completed operation reports failure

- WHEN ACT returns a completed operation with a failure status
- THEN the caller receives both the completion flag and the failure status unchanged
