# Lifecycle evidence

## Sources and policy

The implementation uses Arista-ACT/actrac revision `9992604a6e65b873e91cbedb84f9fd8298d1b092`.
The source files below were retrieved at that exact revision on December 4, 2026.
The older local actrac checkout did not contain that revision, so its working files did not establish the contract.

| Rule                                                                  | Source                                                                                                                                      | Evidence limit                                                                                      |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Numeric states, including Ready as zero                               | [constants.py, lines 54–69](https://github.com/Arista-ACT/actrac/blob/9992604a6e65b873e91cbedb84f9fd8298d1b092/actrac/constants.py#L54-L69) | State names and numbers do not define transitions.                                                  |
| Four direct lifecycle POST requests                                   | [api.py, lines 455–501](https://github.com/Arista-ACT/actrac/blob/9992604a6e65b873e91cbedb84f9fd8298d1b092/actrac/api.py#L455-L501)         | Methods submit requests without state guards.                                                       |
| Deploy from Ready, Start from Stopped, Stop from Running              | ACTuator `package.json`, `menus.view/item/context`, at revision below                                                                       | Existing interface compatibility, not server acceptance.                                            |
| Undeploy from Running or Stopped                                      | Same ACTuator menu and the actrac `OPERATIONS_VALID_STATES` list                                                                            | Application policy with no complete server guarantee.                                               |
| Block actions during all known transitions                            | This change's design                                                                                                                        | Application rule that avoids overlapping lifecycle submissions.                                     |
| Unknown failed-state cleanup and automatic recovery                   | Missing cleanup contract in the pinned sources                                                                                              | No inference from nonzero state or deployment flags.                                                |
| Explicit Deploy from Deployment Failed, blocked Start and Stop        | User-approved application policy on December 4, 2026, described below                                                                       | Caller must confirm topology existence. This does not prove server acceptance or resource rollback. |
| Undeploy from Ready remains unknown in the shared policy              | [Live lifecycle evidence](live-evidence.md) and the ambiguous actrac constants                                                              | The tested server rejected it. This does not establish a cleanup contract across server versions.   |
| Exact identity, fresh reads, one submission per action, bounded waits | This change's design and specification                                                                                                      | Client safeguards cannot make GET followed by POST atomic.                                          |

The reference contains no complete server transition table.
Its `OPERATIONS_VALID_STATES` list also includes transition states and the text `Job Created`.
The API methods neither consume that list nor explain its meaning.
Its contents therefore do not prove server preconditions or a recovery contract.
Failed, Deployment Failed, and Node Quota Reached lack supported cleanup rules.
The implementation reports `unknown` for their Undeploy eligibility.
The pinned [README](https://github.com/Arista-ACT/actrac/blob/9992604a6e65b873e91cbedb84f9fd8298d1b092/README.md) describes deployment and removal without cleanup preconditions.
The pinned [lab example](https://github.com/Arista-ACT/actrac/blob/9992604a6e65b873e91cbedb84f9fd8298d1b092/examples/example_lab_action.py) creates a lab and polls its operation.
Neither source adds a failed-state recovery contract.

## Reviewed policy revision

After the live tests, the user proposed treating Deployment Failed like Ready for deployment purposes.
The review distinguished a state label from proof that ACT removed every allocated resource.
The user approved the following narrower library policy on December 4, 2026:

- Allow a separate explicit Deploy from Deployment Failed after the caller confirms that its topology exists.
- Block Start and Stop from Deployment Failed.
- Keep Undeploy from Deployment Failed unknown because the cleanup contract remains unsupported.
- Stop the Running workflow on every failure state, including at entry and after accepted work, without recovery or retry.

The pure eligibility query only evaluates state and sends no topology request.
The caller must confirm topology existence before a direct Deploy request.
Direct lifecycle methods keep their one-request contract.
Existing lab creation already requires a nonblank topology reference, but that validation does not establish that its topology exists.
Normal callers must select an existing topology rather than inventing a reference.

The approved revision replaces the original task 1.2 requirement for complete cleanup evidence with this explicit policy and its documented limits.
It does not prove that Deployment Failed has no allocated resources or that failed-state Undeploy works.
The missing-topology experiment remained Pending and supplies no evidence about Deployment Failed.
The retained Pending lab stays a separate unresolved cleanup issue.

## ACTuator compatibility and adoption gate

The comparison uses [ACTuator revision 9d987f0eec70d31686f88b7796331f5e9ca3112a](https://github.com/dlobato/actuator/tree/9d987f0eec70d31686f88b7796331f5e9ca3112a).
The files inspected were `src/labPresentation.ts`, `src/labs.ts`, `src/actions.ts`, and `package.json`.

The healthy-state button rules match this policy.
ACTuator maps Failed and Deployment Failed to `actuator.lab.failed`.
Its Undeploy menu includes Running, Stopped, and Failed contexts.
Its direct command validates identity and ownership without evaluating lifecycle state.
Applying this shared policy there will change existing failed-state controls.
No ACTuator caller or control changes form part of this implementation.

Consumer adoption remains incomplete.
The gate requires authoritative cleanup evidence or separately authorized observations on a disposable lab.
A separately reviewed policy revision is another path to resolve the compatibility difference.
The initial implementation performed no live ACT request or cleanup mutation.
The user later authorized the observations in [Live lifecycle evidence](live-evidence.md).
The user then approved the library revision above.
That revision does not authorize ACTuator adoption or remove its existing failed-state Undeploy controls.
The consumer gate stays open until evidence or a separate review resolves those changed controls.

## Validation

The initial implementation commit is `ac9f5d1b1486dfea9e9ac0fe111a6616ffeb04ff`.
The results below describe that initial implementation. Revised-policy validation is recorded separately below.
Validation uses Node.js `v24.23.0` and npm `11.21.3` on December 4, 2026.

| Acceptance area                | Result                            | Scope                                                                                                                                           |
| ------------------------------ | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                | Passed                            | ESLint, Prettier, TypeScript, build, 104 tests, and strict OpenSpec validation.                                                                 |
| Lifecycle regressions          | 23 tests passed                   | All known states, four direct actions, identity constraints, single submissions, receipts, cancellation, connection replacement, and deadlines. |
| README examples                | Passed within the quality gate    | All TypeScript examples compile against public declarations.                                                                                    |
| Strict OpenSpec                | Eight changes passed, zero failed | `openspec validate --all --strict --no-interactive`.                                                                                            |
| Packed runtime                 | Passed                            | An isolated consumer imports the extracted npm package and runs eligibility plus a synthetic deployment workflow.                               |
| Packed declarations            | Passed                            | The consumer compiles all new public types under strict TypeScript with exact optional properties.                                              |
| Packed contents                | Nine expected files               | `LICENSE`, `README.md`, `package.json`, and six compiled files under `dist/`.                                                                   |
| Source formatting              | Passed                            | `git diff --check`.                                                                                                                             |
| Live ACT acceptance            | Partially passed                  | Ready and Stopped workflows reached Running. Running-state Undeploy reached Ready. See the live record for a retained Pending test lab.         |
| Original cleanup evidence gate | Incomplete                        | Ready-state Undeploy failed with an explicit Stopped-or-Running precondition. Numeric failed states were not reached.                           |
| Consumer adoption              | Incomplete                        | ACTuator's failed-state cleanup requires more evidence or a separately reviewed policy revision.                                                |

The first sandboxed quality run stopped in the existing CLI subprocess test.
The full quality gate passed with normal process access.
The package smoke test used synthetic credentials and an injected `fetch` without network requests.
Its deployment receipt reached the observer before operation polling, and deployment reached Running without Start.
The package retained version `0.2.0` for this local acceptance test.
No package was published or staged for release.

The live record resolves Ready-state rejection on the tested server, but it does not establish failed-state cleanup support.
The reviewed task 1.2 uses the approved policy decision rather than claiming new live evidence.
This change stays in `openspec/changes/` until the user separately requests its archive.

## Revised-policy validation

The following results cover the reviewed Deployment Failed policy on December 4, 2026.
The implementation commit is `513ce7f2ca19aaba2e225a67ebbad57b3f111769`.
The run used Node.js `v24.23.0` and npm `11.21.3`.

| Acceptance area                 | Result             | Scope                                                                                                                                       |
| ------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                 | Passed, 105 tests  | ESLint, Prettier, TypeScript, README compilation, build, tests, and strict OpenSpec validation of eight changes.                            |
| Lifecycle regressions           | 24 tests passed    | Revised action eligibility, numeric-string refusal, failure before submission, and failure after accepted Deploy or Start without recovery. |
| Packed runtime and declarations | Passed             | An isolated consumer imports the nine-file npm archive, compiles all lifecycle types, and exercises eligibility plus synthetic workflows.   |
| Reviewed task 1.2               | Complete           | The approved policy revision replaces the original evidence criterion. Failed-state cleanup and automatic rollback remain unproven.         |
| Read-only live follow-up        | Unresolved cleanup | At 10:40:50 UTC, the disposable lab remained Pending despite completed Delete. All five original lab states were unchanged.                 |
| Consumer adoption               | Incomplete         | ACTuator still requires cleanup evidence or a separate review of changes to its failed-state controls.                                      |

The package test confirms that Deployment Failed permits explicit Deploy but does not trigger a workflow recovery mutation.
It uses synthetic credentials and no network requests.
The archive contains no environment file and retains version `0.2.0` without publication.
The sandbox blocked the package preparation hook from updating local Git configuration, but archive creation and independent consumer tests succeeded.
No new live mutation or failure-injection experiment forms part of this revision.
Live cancellation and connection replacement remain unperformed.

## Error status and submission acceptance validation

These results cover uncommitted contract extensions on base commit `d917ce1fc64e03fefffd0bd557776b14b8b68e27` on December 4, 2026.
The run used Node.js `v24.23.0` and npm `11.21.3`.
The API reference remains actrac revision `9992604a6e65b873e91cbedb84f9fd8298d1b092`.
These client fields support [ACTuator PR #20](https://github.com/dlobato/actuator/pull/20) without changing lifecycle eligibility or consumer policy.

| Acceptance area                   | Result              | Scope                                                                                                                                              |
| --------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                   | Passed, 106 tests   | ESLint, Prettier, TypeScript, README compilation, build, tests, and all eight changes under strict OpenSpec validation.                            |
| Lifecycle regressions             | 25 tests passed     | HTTP status, compatible constructors, acceptance markers, exact event order, constraints, cancellation, deadlines, and connection replacement.     |
| HTTP errors                       | Passed              | HTTP 401, 409, and 503 during lab reads, Deploy or Start, and operation polling retain status, code, and existing submission outcomes.             |
| Transport and sensitive data      | Passed              | Network and response parsing failures retain their categories without HTTP status, raw bodies, credentials, or causes.                             |
| Accepted POSTs                    | Passed              | HTTP 204, direct resources, and operation receipts produce one marker per action before later polling or lab reads, including Deploy then Start.   |
| Failed POSTs                      | Passed              | No acceptance marker. Existing `unknown` submission outcomes remain unchanged, including explicit HTTP rejection.                                  |
| Existing direct methods           | Passed              | Deploy, Undeploy, Start, and Stop still send one named POST and preserve empty, resource, and operation responses without reads or waits.          |
| Packed runtime                    | Passed              | An isolated installed consumer exercises acceptance, exact targets, optional receipts, HTTP status, sanitization, and compatible constructors.     |
| Packed declarations               | Passed              | Strict TypeScript with exact optional properties accepts both fields and old calls. Expected type errors reject status writes and `false` markers. |
| Packed contents                   | Nine expected files | Public README, license, package metadata, and six compiled files. Installed runtime and declarations match the build byte for byte.                |
| ACTuator and live ACT integration | Not performed       | No consumer edits, live ACT mutations, package publication, or release staging. Failed-state adoption still requires its separate policy decision. |

The new regressions first failed against the unchanged runtime for missing HTTP 401 status and the missing acceptance marker.
The first full gate passed all tests but rejected oversized OpenSpec requirement descriptions.
The final full gate passed after those requirements were split into focused requirements and scenarios.
The default Node test runner required normal process access because the sandbox blocked its isolated test process.

The package test used `/tmp/act-client-contract.Volowt` as its isolated consumer directory.
It installed the client archive and a local archive of existing `commander@15.1.0` offline, with scripts disabled and no new repository dependency.
The build ran through `npm run check` before `npm pack --ignore-scripts`, so packaging did not need repository preparation hooks.
The consumer compiled its examples and type assertions, then ran its emitted JavaScript against injected `fetch` responses with synthetic credentials.
The tested archive is `dlobato-act-client-0.2.0.tgz`, with SHA-256 `cdb2269d435db54d5b01ef8b94e785149dfa8c380690d818154d07a12ce1b53e`.
The package retains version `0.2.0` and was not published.

Acceptance still establishes neither successful operation completion nor observed Running state.
Cancellation cannot undo accepted ACT work, and a failed POST retains `unknown` even when its HTTP status identifies rejection.
No live authentication-expiry test or ACTuator integration test forms part of this revision.
The failed-state controls require a separate consumer policy decision before adoption.
