# act-lab-lifecycle Specification

## Purpose

Give consumers one lab-action policy and an explicit, bounded workflow that brings an exact lab to Running without repeating mutations.

## Requirements

### Requirement: Shared action eligibility

The library MUST expose a pure eligibility query for Deploy, Undeploy, Start, and Stop.
It MUST return `allowed`, `blocked`, or `unknown` and a reason for unavailable actions.
It MUST preserve state zero and MUST NOT coerce text into numeric states.

#### Scenario: Start requires a stopped deployed lab

- WHEN the caller evaluates Start for `STOPPED`
- THEN eligibility is `allowed`
- AND Start for `READY` is `blocked` with a reason to deploy first
- AND Start for `RUNNING` is `blocked` because the lab already runs

#### Scenario: Deploy and Stop use stable states

- WHEN the caller evaluates Deploy or Stop for a stable healthy state
- THEN Deploy is allowed only for `READY`
- AND Stop is allowed only for `RUNNING`
- AND other stable healthy states produce `blocked` with a reason

#### Scenario: Healthy deployed lab can be undeployed

- WHEN the caller evaluates Undeploy for `RUNNING` or `STOPPED`
- THEN eligibility is `allowed` under the documented application policy
- AND the result does not guarantee server acceptance

#### Scenario: Deployment Failed permits a separate explicit Deploy

- WHEN the caller evaluates an action for `DEPLOYMENT_FAILED`
- THEN Deploy is `allowed` under the reviewed application policy
- AND Start and Stop are `blocked`
- AND Undeploy remains `unknown` because its cleanup contract is unsupported
- AND the caller must confirm that the referenced topology exists before a separate Deploy request
- AND the pure query performs no topology lookup or claim about allocated resources

#### Scenario: Transition is already active

- WHEN a known state reports an active transition
- THEN another lifecycle action is `blocked` with a reason to wait

#### Scenario: State or recovery rule is unsupported

- WHEN the state is missing, nonnumeric, unrecognized, or lacks a supported failure-recovery rule
- THEN eligibility is `unknown` with a reason
- AND the library does not infer deployment from a nonzero value

### Requirement: Evidence for lifecycle policy

The library MUST document each enforced rule and distinguish application policy from upstream guarantees.
It MUST retain the API source revision and identify unsupported recovery rules.
Consumer adoption MUST wait until existing Undeploy cleanup behavior has an evidence-backed rule or a separately reviewed policy change.

#### Scenario: Reference lacks a recovery contract

- WHEN the pinned API reference does not define Undeploy from `FAILED` or `DEPLOYMENT_FAILED`
- THEN documentation identifies the missing evidence
- AND the reviewed library policy leaves that cleanup unsupported without claiming automatic rollback
- AND consumer adoption remains incomplete until evidence or a separate review resolves its changed cleanup controls
- AND the library does not claim that an offline fixture proves server support

### Requirement: Direct lifecycle request compatibility

Existing direct lifecycle methods MUST retain their request and response contracts.
Each invocation MUST send only its named mutation and return without implicit reads, waiting, retries, or chained actions.
Eligibility queries MUST send no request.

#### Scenario: Direct Start remains one request

- WHEN a connected caller invokes the existing direct Start method
- THEN the library sends its Start request once and preserves the returned receipt
- AND it does not deploy the lab or read its state first

### Requirement: Workflow target constraints

The Running workflow MUST bind an exact lab ID, expected owner, expected topology definition, and connection generation.
Every mutation MUST follow a fresh read that matches those constraints and permits the action.
Missing or conflicting identity data MUST stop the workflow before another mutation.

#### Scenario: Ownership or topology changes

- WHEN a fresh read reports another ID, owner, or topology definition before deployment or Start
- THEN the workflow stops without that mutation
- AND it does not select another lab by name

### Requirement: Explicit Running workflow

The library MUST expose an explicit workflow that reaches Running from supported states.
It MUST deploy from `READY`, start from `STOPPED`, and return from `RUNNING`.
It MUST submit Deploy and Start at most once each per invocation.
The workflow MUST NOT create, stop, undeploy, or delete resources.

#### Scenario: Lab already runs

- WHEN the first fresh constrained read reports `RUNNING`
- THEN the workflow returns that record without a mutation

#### Scenario: Failure states do not trigger workflow recovery

- WHEN any workflow observation reports `FAILED`, `DEPLOYMENT_FAILED`, or `NODE_QUOTA_REACHED`
- THEN the invocation stops without another mutation, including when the first observation reports failure
- AND the separate explicit Deploy eligibility does not trigger recovery or a retry inside the workflow

#### Scenario: Deployment reaches Running

- WHEN deployment succeeds and a fresh constrained read reports `RUNNING`
- THEN the workflow returns without Start

#### Scenario: Deployment leaves the lab stopped

- WHEN deployment succeeds and a fresh constrained read reports `STOPPED`
- THEN the workflow submits Start once and waits for observed `RUNNING`

#### Scenario: Transitional state remains after an accepted action

- WHEN a supported transitional state remains after operation completion
- THEN the workflow continues bounded reads without repeating the mutation
- AND a terminal failure or unsupported state stops the workflow

### Requirement: Operation and state completion

The workflow MUST distinguish request acceptance, successful operation completion, and observed Running state.
A recognized operation MUST have a usable operation ID.
Its final record MUST match that ID, report boolean completion, and use case-insensitive `Completed` for success.
An empty or resource response MUST trigger fresh state observation without inventing an operation ID.

#### Scenario: Operation fails or has an uncertain outcome

- WHEN an operation fails, has an unknown terminal status, lacks required fields, or returns a contradictory ID
- THEN the workflow stops without another mutation
- AND the result does not claim that the lab runs

#### Scenario: Mutation returns no operation

- WHEN ACT accepts a mutation with an empty or resource response
- THEN the workflow rereads the exact constrained lab within its deadline
- AND it does not repeat the mutation because an operation receipt is absent

### Requirement: One bounded workflow lifetime

The workflow MUST use one elapsed-time deadline for reads, operation waits, mutations, and delays.
It MUST cap each request by the remaining time and stop on the first failed request.
Cancellation and connection replacement MUST stop delays and prevent later mutations.
It MUST discard late responses from an obsolete connection.

#### Scenario: Connection changes during an operation wait

- WHEN the client disconnects or reconnects while the workflow waits
- THEN the workflow stops rather than polling with the replacement session
- AND it submits no later lifecycle action

#### Scenario: Deadline expires during a request or delay

- WHEN the total workflow deadline expires
- THEN active work is canceled locally and the workflow stops
- AND a subsequent stage does not receive a fresh total timeout

### Requirement: Preserve uncertain outcomes

The workflow MUST NOT retry mutations or perform fallback deployment, rollback, or automatic cleanup after failure.
Errors MUST distinguish local refusal before submission from an uncertain submitted outcome.
Cancellation or timeout after submission MUST NOT imply that ACT canceled its work.
Errors MUST exclude credentials, raw response bodies, and raw causes.

#### Scenario: Connection fails after submission

- WHEN a lifecycle request fails with a transport error after submission starts
- THEN the workflow reports an uncertain outcome and stops
- AND it sends no retry or cleanup request

### Requirement: Preserve lifecycle HTTP status

`LabLifecycleError` MUST expose optional readonly `status` and preserve the original `ACTError` status when wrapping it.
Existing constructor calls, error codes, and submission outcomes MUST remain compatible.

#### Scenario: HTTP status survives lifecycle wrapping

- WHEN a lab read, lifecycle POST, or operation poll fails with HTTP 401
- THEN the lifecycle error retains `code: "http"` and `status: 401`
- AND the submission outcome remains `none` before a write, `unknown` for the failed POST, or `accepted` during operation polling
- AND HTTP 409 and HTTP 503 retain their status and existing submission outcomes
- AND a network failure retains `code: "network"` without an HTTP status
- AND errors exclude response bodies, credentials, and raw causes

### Requirement: Selected progress and receipts

The workflow MUST expose selected progress, each accepted operation receipt, and its terminal observation to the caller.
It MUST report an accepted receipt before waiting so the consumer can retain it after cancellation or failure.
Progress MUST exclude raw nested resource data and credentials.
Only a fresh constrained `RUNNING` read establishes workflow success.

#### Scenario: Cancellation follows an accepted receipt

- WHEN the workflow receives an operation receipt and the caller then cancels
- THEN the caller already has its selected operation ID and status fields
- AND the final outcome retains uncertainty about server work

### Requirement: Accepted submission updates

`LabLifecycleUpdate` MUST expose optional `submitted?: true`.
The workflow MUST emit exactly one marked update after each successful lifecycle POST and before later polling or lab observation.
The marked update MUST include the exact lab ID and action, with an optional selected receipt.
Existing cancellation, deadline, and connection safeguards MUST govern that update.

#### Scenario: Only accepted POSTs receive the marker

- WHEN the workflow emits pre-submission progress, later operation observations, or the final Running update
- THEN those updates omit the marker
- AND failed POST requests produce no marked update

#### Scenario: Accepted POST has no operation receipt

- WHEN ACT accepts a lifecycle POST with HTTP 204 or a direct resource response
- THEN the caller receives one `submitted: true` update for the exact lab ID and action before the next lab observation
- AND HTTP 204 includes no receipt or invented operation ID
- AND acceptance does not establish operation success or Running state

#### Scenario: Deploy and Start each report acceptance

- WHEN deployment leaves the lab Stopped and the workflow then submits Start
- THEN Deploy and Start each emit exactly one marked update after their successful POST
- AND any operation receipt arrives with that action's marked update before operation polling
- AND later operation observations and the final Running update are unmarked
