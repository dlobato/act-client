# Design

## Context

See [the proposal](proposal.md) for motivation and the API source revision.
`src/index.ts` exports numeric states, direct lifecycle methods, `ACTError`, and `waitForOperation()`.
Direct mutations currently send one POST and preserve the server response.
ACTuator separately maps state to buttons and sequences deployment, operation waits, state reads, and optional Start.

## Goals / Non-Goals

The design centralizes lifecycle decisions while preserving direct request behavior.
It keeps the workflow bound to one captured resource and connection.
It adds no dependency, generic state-machine framework, automatic recovery, CLI command, or background watcher.
The other audit proposals remain outside this change.

## Decisions

### Export one pure policy query

Add `LabAction` for `deploy`, `undeploy`, `start`, and `stop`.
Add `getLabActionAvailability(state: unknown, action: LabAction)` with a discriminated result.
The result has `status: "allowed" | "blocked" | "unknown"` and a reason when unavailable.
This one function serves buttons, command guards, and workflow decisions.
An injected policy engine or caller-defined transition table adds no required behavior.

Use the existing `LAB_STATES` values without coercion.
The reviewed application policy is:

| State                           | Deploy  | Undeploy                 | Start   | Stop    |
| ------------------------------- | ------- | ------------------------ | ------- | ------- |
| `READY`                         | Allowed | Unknown pending evidence | Blocked | Blocked |
| `DEPLOYMENT_FAILED`             | Allowed | Unknown cleanup contract | Blocked | Blocked |
| `STOPPED`                       | Blocked | Allowed                  | Allowed | Blocked |
| `RUNNING`                       | Blocked | Allowed                  | Blocked | Allowed |
| Known transitional state        | Blocked | Blocked                  | Blocked | Blocked |
| Other failure or unusable state | Unknown | Unknown                  | Unknown | Unknown |

Known transitional states are `PENDING`, `STOPPING`, `DEPLOYING`, `UNDEPLOYING`, `REBOOTING`, `STARTING`, and `CONFIGURING`.
The Running workflow waits through these states but submits no mutation while they remain active.
Failure states are `FAILED`, `DEPLOYMENT_FAILED`, and `NODE_QUOTA_REACHED`.
The Running workflow stops on those states.
An allowed Deploy from `DEPLOYMENT_FAILED` applies only to a separate explicit action.
The pure query evaluates state, so the caller must first confirm that the referenced topology exists.
The direct Deploy method retains its one-request contract without an implicit topology lookup.
The workflow refuses failure states even at entry and does not turn this rule into automatic recovery.

The table records application policy agreed for this change, not a complete server contract.
State constants and endpoint contracts come from the pinned actrac revision.
Current ACTuator behavior provides compatibility evidence for healthy-state buttons, not proof of server acceptance.
The user approved the Deployment Failed revision on December 4, 2026, after reviewing the live results and missing rollback evidence.
This replaces task 1.2's demand for complete cleanup evidence with an explicit library policy decision and recorded limits.
It does not equate Deployment Failed with Ready or prove that all allocated resources were removed.
Undeploy from Ready and failure states remains unknown under this shared policy.
ACTuator adoption still requires cleanup evidence or a separate review of its changed failed-state controls.
Do not replace unsupported cells with inferred deployment flags.

### Keep direct methods unchanged

Do not add a GET to `deployLab()`, `undeployLab()`, `startLab()`, or `stopLab()`.
Existing callers retain request counts, raw records, and immediate receipts.
Guarded consumers call the policy with an already retrieved record.
This avoids duplicate validation requests and preserves an explicit direct API for server-supported behavior outside the application policy.

### Add one explicit Running workflow

Add `ensureLabRunning(id, options)` to `ACTClient`.
Its options extend the existing wait durations and cancellation signal.
Require nonblank `expectedUser` and `expectedTopologyDefinition` for the captured target.
Accept an optional synchronous `onUpdate` callback for selected progress and receipts.
Return the final fresh lab record unchanged, including unknown fields.

Every workflow read requires the exact ID, owner, and topology definition.
Before every mutation, reread the lab and apply the policy to that record.
If the record changes, use its latest supported state or stop on a constraint mismatch.
No read can make the subsequent write atomic, so ACT remains the final authority.

From Ready, deploy once and wait for any recognized operation to succeed.
Then reread the lab rather than assuming that deployment requires Start.
From Stopped, start once and wait for the resulting state.
From Running, return without a mutation.
If an already submitted action remains necessary, continue bounded observation without repeating that action.
There is no automatic cleanup or recovery from an uncertain outcome.
A failure state observed before submission or after accepted work stops the invocation without a new deployment.

### Bound the whole invocation

Reuse the `waitForOperation()` timing and cancellation approach.
Default to a total wait of 1,800,000 milliseconds and a poll interval of 10,000 milliseconds.
Keep `timeoutMs` as the per-request limit, capped by the remaining elapsed-time deadline.
The deadline covers POST requests, GET requests, operation waits, and delays.

Bind internal polling to the captured `#sessionVersion` and cancellation lifetime.
Disconnect or reconnect must stop the workflow before a wait can use a replacement token.
This safeguard applies throughout this workflow without broadening the change into a general session API.
Release timers and listeners on every exit.

### Preserve receipts and uncertainty

Report phases such as Deploying, Starting, Waiting, and Running through `onUpdate`.
Report each accepted operation before waiting and report its final selected status afterward.
Add optional `submitted?: true` to `LabLifecycleUpdate`.
Set it exactly once after each successful lifecycle POST, before operation polling or lab observation, under the existing lifetime safeguards.
That update includes the exact lab ID and action, with an optional selected receipt.
HTTP 204 produces this update without a receipt or invented operation ID.
Direct resource responses and operation receipts use the same marker.
Pre-submission progress, later operation observations, and the final Running update omit it.
Failed POST requests emit no acceptance update.
Acceptance establishes neither operation success nor observed Running state.
Events contain the lab ID, numeric state when usable, action, and selected receipt fields.
Receipt fields are `schema_type`, `id`, `status`, and `is_completed` when usable.
Exclude raw results, topology documents, device objects, and credentials.

Require exact operation identity, boolean completion, and case-insensitive `Completed` before continuing from a recognized operation.
Treat failed or unrecognized terminal outcomes as workflow failures.
An empty or direct resource receipt starts state observation without resubmission.

Use one lifecycle error type for policy refusal, failed operation or state, and workflow context around transport failures.
Expose only selected target, stage, operation ID, and submission outcome fields.
Submission outcomes distinguish no submission, accepted work, and an unknown request outcome.
Preserve sanitized `ACTError` categories without including raw causes or response bodies.
Append optional readonly `status?: number` to the `LabLifecycleError` constructor so existing calls remain compatible.
When wrapping `ACTError`, preserve its status alongside its code without changing submission outcomes.
HTTP 401 identifies authentication failure, HTTP 409 identifies rejection, and HTTP 503 identifies server failure.
Network failures have no HTTP status.
Failed POSTs retain `unknown`, including explicit HTTP rejections. Read failures before submission retain `none`, and polling failures retain `accepted`.
If an observer throws, stop later work without replay and retain the submission outcome already reached.

## Risks / Trade-offs

Failure cleanup lacks a complete upstream contract.
Keep adoption gated until evidence resolves existing Undeploy behavior or a separate reviewed change revises that policy.

A resource can change between its last read and a POST.
Retain server rejection and stop without retries or fallback mutations.

Cancellation cannot undo accepted work.
Deliver receipts before waiting and report uncertainty after a submitted stage stops.

## Migration Plan

Add the new exports and tests without changing existing method signatures or CLI behavior.
Run the complete library quality gate and compile public examples.
Release the library through its existing approved release workflow in a separately authorized step.
Then implement the companion ACTuator change against that released version.
Rollback the consumer dependency and caller changes if adoption fails.
Leave all proposed requirements under this change until implementation and validation finish.
