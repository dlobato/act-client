# Tasks

## 1. Topology lifecycle

- [x] 1.1 Add the topology request type and creation and deletion methods in `src/index.ts`. Extend `test/topologies.test.mjs` for request bodies, exact IDs, invalid input, cancellation, and no mutation retries. Make sure that the focused tests pass.
- [x] 1.2 Add topology create and delete commands in `src/cli-command.ts`. Cover JSON file errors before login, authorization, receipts, sanitized output, and logout in `test/cli.test.mjs`. Make sure that existing topology reads still pass.
- [x] 1.3 Document the topology API and JSON file commands in `README.md`. Make sure that its TypeScript examples compile through `test/docs.test.mjs`.

## 2. Explicit operation waiting

- [x] 2.1 Add the wait parameters and helper in `src/index.ts`. Extend `test/operations.test.mjs` for immediate completion, pending reads, failed completion, malformed responses, and request failures. Make sure that reads and mutations retain their current behavior.
- [x] 2.2 Cover the total deadline and cancellation during requests and delays in the existing operation and cancellation tests. Use short controlled waits or fake timers. Make sure that waiting stops without further requests.
- [x] 2.3 Add `operations wait` with duration flags, terminal status handling, and selected `result_id` output. Extend CLI tests for argument failures before login, unsuccessful completion, timeout, and nested secret exclusion. Make sure that `operations show` output remains unchanged.
- [x] 2.4 Document the library wait parameters and CLI exit meanings in `README.md`. Make sure that examples distinguish a successful request from a successful operation.

## 3. Device addresses

- [x] 3.1 Add `labs devices` through the existing lab detail method. Make mutation classification explicit so this read command never prompts. Extend CLI tests for grouped devices, empty collections, unavailable data, malformed entries, and selected output.
- [x] 3.2 Document the selected device fields and the requirement for host mapping validation in `README.md`. Make sure that CLI tests exclude nested credentials and retain existing lab output.

## 4. Integration

- [x] 4.1 Run `npm run check` and review the final changes against all three specifications. Record the results and live-test limits here. Keep the change unarchived until implementation and validation finish.

## Validation results

- `npm run check` passed with 81 offline tests, lint, formatting, TypeScript, and strict OpenSpec validation.
- The test suite compiled the README TypeScript examples against the public declarations.
- Final review covered topology contracts, bounded waits, cancellation, CLI output, and existing command behavior against all three specifications.
- The change contains no pipeline example or orchestration script, as requested.
- No live ACT requests or consuming project changes were made. Offline tests do not establish live tenant compatibility.

## Workflow follow-up

- Run a live test only after separate authorization for a disposable topology and lab.
- Archive this change after implementation, validation, and review finish.
