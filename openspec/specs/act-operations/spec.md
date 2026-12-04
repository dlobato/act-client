# act-operations Specification

## Purpose

Let callers inspect an asynchronous ACT operation and decide when to refresh its status.

## Requirements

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

### Requirement: Explicit operation waiting

The client MUST offer explicit waiting for an exact operation ID through repeated GET requests.
It MUST return the operation unchanged when `is_completed` is true, including unsuccessful completion.
It MUST NOT infer success from completion alone.
Existing individual reads and mutations MUST retain their immediate return behavior.

#### Scenario: Wait through an incomplete operation

- WHEN ACT returns an incomplete operation followed by a completed operation
- THEN the wait returns the completed record with its status and result unchanged
- AND it sends no mutation requests

#### Scenario: An operation completes unsuccessfully

- WHEN ACT returns `is_completed: true` and `status: "Failed"`
- THEN the wait returns that failed record without interpreting it as success

### Requirement: Wait limits

An operation wait MUST accept a positive finite total timeout and polling interval.
Defaults MUST be 1,800 seconds for the total timeout and 10 seconds for the interval.
The first GET MUST start without an initial sleep.
The total timeout MUST cover requests and delays and MUST abort an active request when it expires.

#### Scenario: The total timeout expires

- WHEN the operation remains incomplete until the total timeout expires
- THEN the wait raises a timeout error and starts no further GET requests

#### Scenario: Reject invalid wait parameters

- WHEN the caller supplies a zero, negative, nonnumeric, or infinite wait duration
- THEN the client rejects the parameters before requesting operation status

### Requirement: Wait cancellation and request failures

A caller signal MUST cancel both polling delays and active requests.
Waits MUST retain the existing timeout for each request, subject to the remaining total time.
HTTP, transport, and malformed-response failures MUST stop the wait without automatic retries.
Errors MUST exclude response bodies and credentials.

#### Scenario: Cancel between requests

- WHEN the caller cancels a wait during its polling delay
- THEN the wait raises an abort error without starting another request

#### Scenario: An operation read fails

- WHEN ACT returns an HTTP failure during a wait
- THEN the wait raises the existing HTTP error without another request

### Requirement: Operation field requirements during waiting

A status response during waiting MUST contain a boolean `is_completed` and a nonempty string `status`.
If either field is absent or has an invalid type, the wait MUST fail as a malformed response.
Unknown fields and result shapes MUST remain unchanged in valid records.

#### Scenario: An invalid completion flag arrives

- WHEN ACT returns an operation with `is_completed: "false"`
- THEN the wait reports a malformed response instead of treating the string as completion
