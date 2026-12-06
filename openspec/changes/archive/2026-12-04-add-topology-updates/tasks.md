# Tasks

Implementation requires a separate user request.
Keep all tasks incomplete until their stated evidence exists.

## 1. Content update contract

- [x] 1.1 Add `UpdateTopologyRequest` and `updateTopology` through the existing transport. Cover exact PATCH paths, explicit bodies, and unknown document fields in `test/topologies.test.mjs`.
- [x] 1.2 Cover invalid IDs, invalid document shapes, ignored extra request properties, and accepted empty objects before network access.
- [x] 1.3 Cover unchanged receipts, empty responses, HTTP failures, timeout, and cancellation. Assert one mutation and no hidden reads or lab requests.
- [x] 1.4 Export the request type and update exact method assertions and the strict TypeScript consumer. Run the public API tests.
- [x] 1.5 Document content-only updates in README. Run `test/docs.test.mjs` against the compiled examples.

## 2. Operation validation diagnostics

- [x] 2.1 Add and export `TopologyValidationFailure` and `getTopologyValidationFailure`. Cover multiline errors, original result identity, unknown fields, and absent optional metadata.
- [x] 2.2 Cover pending, successful, unrelated, and malformed operations. Assert undefined results without mutation and case-insensitive failed status recognition.
- [x] 2.3 Add regression coverage for accepted updates followed by completed validation failures. Assert that operation waiting preserves the full result and nested error code.
- [x] 2.4 Update runtime export assertions, packed package assertions, and strict consumer imports. Run their focused tests.
- [x] 2.5 Add a compiled README example for explicit waiting, full diagnostics, generic fallback, and final topology retrieval. Run the documentation tests.

## 3. HTTP validation diagnostics

- [x] 3.1 Export `ACTValidationIssue` and add the public `ACTError.validationIssues` accessor with private storage. Test constructor compatibility and selected-field copies.
- [x] 3.2 Extract HTTP 422 detail entries in the shared transport. Test multiple issues, numeric paths, malformed entries, discarded fields, and unchanged generic errors.
- [x] 3.3 Bound HTTP 422 body reading to 65,536 bytes. Test exact limits, overflow, multibyte text, misleading Content-Length, JSON media types, and malformed JSON.
- [x] 3.4 Preserve timeout and cancellation during diagnostic reading. Test stalled streams, read failures, body cleanup, and absence of retries.
- [x] 3.5 Extend security tests with synthetic secrets in selected and discarded fields. Assert that messages, stacks, JSON, default inspection, and causes exclude diagnostic contents.
- [x] 3.6 Extend strict consumer coverage for readonly issues and `loc` segments. Run the public API and packed package tests.
- [x] 3.7 Document explicit sensitive-data access, request paths, topology message limits, and generic fallbacks in README. Run the compiled documentation tests.

## 4. Integration and review

- [x] 4.1 Run `npm run check` and record its result after implementation. Resolve failures before completion.
- [x] 4.2 Repeat valid and invalid updates through the public API on a disposable topology with `.env` credentials. Record operation outcomes, final content comparisons, preserved identity, and cleanup without credentials or raw response bodies.
- [x] 4.3 Review the complete diff against both delta specs and the pinned actrac source. Resolve findings and retain explicit limits for concurrent writes and deployed labs.

## Workflow follow-up

- After implementation, review, and required validation pass, synchronize the delta specs into the main specifications.
- Archive the completed change in the same implementation task and run strict OpenSpec validation.
- Keep package publication and ACTuator implementation subject to separate user requests.
