# Proposal

## Why

ACTuator repeats lab-state rules in its buttons and Create and Run workflow, while standalone actions do not evaluate state before submission.
The library needs one lifecycle policy that consumers can reuse without changing its direct REST methods.

## What Changes

- Export action eligibility with `allowed`, `blocked`, or `unknown` results and a reason when an action is unavailable.
- Define an explicit application policy for known states and record the evidence behind each rule.
- Add an explicit `ensureLabRunning()` workflow with fresh resource reads, bounded waits, and at most one deployment and Start request.
- Preserve captured ownership and topology constraints before every workflow write.
- Report selected progress and operation receipts so consumers can retain their interface and history.
- Preserve optional HTTP status in sanitized lifecycle errors without changing codes or submission outcomes.
- Mark each accepted lifecycle POST with `submitted: true`, including responses without an operation receipt.
- Preserve the request count, response records, and immediate-return behavior of existing lifecycle methods.
- Stop after rejection, cancellation, connection replacement, failed operations, or unsupported states without retries or cleanup mutations.

The user approved a policy revision on December 4, 2026, after the live evidence review.
Deployment Failed permits a separate explicit Deploy after the caller confirms that its topology exists.
Start and Stop are blocked, and Undeploy remains unknown for that state.
The Running workflow still stops on every failure state without recovery.
This decision does not establish automatic rollback or absence of allocated resources.
Failed-state cleanup remains an explicit gate before consumer adoption.

## Capabilities

### New Capabilities

- `act-lab-lifecycle`: Shared action eligibility and an explicit workflow that brings an exact, constrained lab to Running.

### Modified Capabilities

None.
Existing direct requests retain their contracts.
The repository currently keeps their foundation requirements in `openspec/changes/add-act-rest-client/`.
This change does not assume that those requirements already exist in `openspec/specs/`.

## Impact

Implementation will affect public exports in `src/index.ts`, lifecycle tests, cancellation tests, and library examples in `README.md`.
It requires no new runtime dependency, CLI command, package-format change, or automatic polling after ordinary mutations.

The API reference is [Arista-ACT/actrac revision 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
Its `actrac/constants.py` defines state values, and `actrac/api.py` defines lifecycle requests.
It does not define a complete transition table.
Proposed application rules are not claims that every ACT version accepts those transitions.

The companion change is [ACTuator: adopt-client-lifecycle-policy](https://github.com/dlobato/actuator/tree/docs/adopt-client-lifecycle-policy/openspec/changes/adopt-client-lifecycle-policy).
The contract extensions support [ACTuator PR #20](https://github.com/dlobato/actuator/pull/20) without changing its failed-state controls.
The library must ship the required exports before ACTuator adopts them.
No live ACT operation is authorized by this proposal.
