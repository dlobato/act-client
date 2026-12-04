# Tasks

## 1. Session and requests

- [x] 1.1 Implement the HTTPS request transport and add the Node.js test command. Test tenant URL rejection, redirects, status failures, and malformed JSON.
- [x] 1.2 Implement authentication and logout with private credentials. Return optional `user_name` and `expiration` without the token. Test login payloads, valid metadata, missing or unusable metadata, bearer headers, invalid tokens, token clearing, and credential redaction. Use synthetic nested passwords in response error tests.
- [x] 1.3 Add request timeouts and caller cancellation. Test cancellation before requests, during fetch, and during response body reads.
- [x] 1.4 Add shared pagination. Test multiple pages, changed page sizes, missing totals, empty results, invalid metadata, and preserved filters. Test a filtered `total` against a larger `resource_total`.
- [x] 1.5 Document connection setup, optional session metadata, cancellation, HTTP errors, and custom certificate authorities. Keep raw resource responses out of logs and examples. Compile the documented connection example.

## 2. Side panel API support

- [x] 2.1 Implement lab lists and details with state constants. Test filter encoding, Ready as zero, resource ID handling, empty IDs, and preservation of `devices: null` in lists.
- [x] 2.2 Implement lab creation, updates, deletion, and lifecycle actions. Test wire payloads, empty descriptions, omitted fields, action paths, and no automatic retries.
- [x] 2.3 Implement existing topology lists and details. Test filters, zero device counts, and preservation of topology filenames for lab creation. Test `topology: null` in lists and synthetic nested fields in details.
- [x] 2.4 Implement individual operation retrieval. Test incomplete operations and completed failures without automatic polling.
- [x] 2.5 Document current-user defaults for the future side panel through explicit `user` and `created_by` filters. Require a username before the example lists resources. Cover topology selection, nullable list fields, operation refreshes, and sensitive detail records. Compile examples and make sure that runtime imports exclude VS Code.

## 3. Integration validation

- [x] 3.1 Run the full offline test suite, type analysis, build, and strict OpenSpec validation. Record the commands and results.
- [x] 3.2 Inspect an npm package preview and import the built entry point. Make sure that exports and declarations resolve and development artifacts stay excluded.

## Validation results

Validation ran on 2026-12-01 with Node.js v22.14.0 and npm 10.9.2.
All implementation tests used synthetic responses without live ACT requests.

| Command or inspection                                                                 | Result                                                                                                           |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `npm test`                                                                            | Passed all seven test files. This command also builds the package.                                               |
| `node --test --experimental-test-isolation=none --test-reporter=spec test/*.test.mjs` | Passed all 51 tests, including compilation of the four README examples.                                          |
| `npm run typecheck`                                                                   | Passed strict TypeScript analysis.                                                                               |
| `npm run build`                                                                       | Produced `dist/index.js` and `dist/index.d.ts`.                                                                  |
| `npm run spec:check`                                                                  | Passed strict validation of the active change.                                                                   |
| `git diff --check`                                                                    | Passed.                                                                                                          |
| `npm pack --dry-run --json --ignore-scripts --cache /tmp/act-client-npm-cache`        | Preview contained only `README.md`, `package.json`, `dist/index.js`, and `dist/index.d.ts`.                      |
| Public ESM import through `node --input-type=module`                                  | Loaded `ACTClient`, `ACTError`, and `LAB_STATES` through the package exports.                                    |
| Runtime and credential inspections                                                    | No runtime imports or dependencies. The stored API token was absent from tracked files, tests, and build output. |

The package remains private.
The local `.env` file remains ignored by Git with owner-only permissions (`600`).
Live lab mutations and compatibility of this TypeScript client with an ACT tenant remain untested.

## Workflow follow-up

- Review the implementation before archiving this change.
- Keep live mutation tests separate and require explicit authorization before those tests.
- The read-only exploration in `design.md` does not complete any implementation task or prove compatibility of the future TypeScript client.
