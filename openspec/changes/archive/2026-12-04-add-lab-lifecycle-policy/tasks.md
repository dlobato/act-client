# Tasks

## 1. Resolve the cleanup evidence gate

- [x] 1.1 Record sources for each lifecycle rule, including the pinned actrac revision, in the lifecycle documentation. Distinguish application policy from server guarantees.
- [x] 1.2 Record Ready-state rejection and the user-approved Deployment Failed policy revision. Allow only a separate explicit Deploy after topology validation, block Start and Stop, and leave cleanup unsupported. Preserve the consumer adoption gate and the unresolved Pending test lab.
- [x] 1.3 Compare the resolved cleanup policy with ACTuator's existing controls. Record compatibility evidence or obtain separate review for any behavior revision before adoption.

## 2. Export the shared eligibility query

- [x] 2.1 Add `LabAction` and `getLabActionAvailability()` to the public exports. Add table-driven tests for every known state and action, including unavailable reasons.
- [x] 2.2 Add tests for state zero, missing values, numeric strings, and unrecognized values. Make sure that unsupported states return `unknown` without coercion or requests.
- [x] 2.3 Add request-count regression tests for all four direct lifecycle methods. Make sure that each sends one named mutation and preserves its response without implicit reads or waits.
- [x] 2.4 Document eligibility results and the evidence limits in `README.md`. Compile an example that evaluates an existing lab record without another GET.

## 3. Add the constrained Running workflow

- [x] 3.1 Add `ensureLabRunning()` with required owner and topology constraints. Test exact IDs, blank constraints, missing identity fields, and changed ownership or topology before each mutation.
- [x] 3.2 Implement the Ready, Stopped, Running, transition, and failure paths. Test deployment directly to Running and deployment followed by Start, with at most one submission per action.
- [x] 3.3 Integrate operation waits and fresh state observations. Test exact operation IDs, malformed receipts, boolean completion, case-insensitive success, failed operations, and empty or resource responses.
- [x] 3.4 Bind every workflow request and delay to one deadline and captured connection generation. Test cancellation, reconnect, delayed responses, request timeout limits, and listener cleanup without replacement-session requests.
- [x] 3.5 Add selected progress and receipt updates plus sanitized lifecycle errors. Test receipt delivery before waiting, observer exceptions, accepted work, uncertain submission, and absence of raw resource data.
- [x] 3.6 Document workflow constraints, timing defaults, progress, and uncertain outcomes in `README.md`. Compile examples against the public exports and explain that cancellation cannot undo accepted work.

## 4. Validate the integrated library

- [x] 4.1 Run `npm run check` and the strict OpenSpec validation. Record the final results against the implementation commit.
- [x] 4.2 Import the new exports from the packed package and exercise eligibility plus a synthetic-fetch workflow. Make sure that package consumers receive the documented types and runtime exports.
- [x] 4.3 Record the final evidence matrix and any unperformed live acceptance. Keep consumer adoption incomplete while cleanup evidence or separately reviewed policy changes remain unresolved.

## 5. Extend lifecycle error and acceptance contracts

- [x] 5.1 Preserve optional readonly HTTP status in lifecycle errors with compatible constructor calls. Test HTTP 401 during reads, mutations, and polling, HTTP 409 rejection, HTTP 503, network failures, and sanitized context without changing outcomes.
- [x] 5.2 Mark exactly one update per accepted POST with `submitted: true`, exact lab ID, action, and optional receipt. Test HTTP 204, direct resources, operation receipts, Deploy followed by Start, event order, failed POSTs, and existing lifetime safeguards.
- [x] 5.3 Update public API documentation and compiling examples for status, unchanged submission outcomes, and acceptance without receipts. Preserve the separate consumer policy gate.
- [x] 5.4 Run `npm run check` and exercise packed runtime fields plus TypeScript declarations in an isolated consumer. Record evidence and remaining integration limits without package publication or live mutations.

## Workflow follow-up

- Release the library through the existing release process only after separate authorization.
- Implement ACTuator adoption against that released version.
- Keep these proposed requirements in the change directory until implementation and validation finish.
