# Design

## Context

See [proposal.md](proposal.md) for the problem and scope.
The inspected checkout is `8e457813c1bff07545c0d3c09ec02c25367dd214`.
The package uses ESM, TypeScript NodeNext, native fetch, Commander, and Node tests.
ESM is the standard JavaScript module format.
The current source contains a 679-line library file and a separate 474-line CLI module.
Tests already separate sessions, pagination, resources, cancellation, lifecycle behavior, CLI behavior, and documentation.

The installed development stack includes ESLint, typescript-eslint, Prettier, Husky, lint-staged, TypeScript, and OpenSpec.
CI runs `npm run check` on Node.js 22.12.0 and 24.
The API contract remains pinned to actrac revision `9992604a6e65b873e91cbedb84f9fd8298d1b092`.

## Goals / Non-Goals

Each module will own one recognizable responsibility.
The public package entry will explicitly export the same values and types.
Private credentials and connection state will stay under one owner.

This design excludes new endpoints, retries, caching, resource classes, public subpaths, and new runtime targets.
It also excludes a CLI command redesign, a test framework migration, and a bundler.
The existing lab and topology endpoint methods remain together because most methods contain only one request.

## Decisions

### Use patterns from comparable TypeScript libraries

The following public GitHub observations were retrieved on December 4, 2026.
Stars indicate visibility rather than correctness, download counts, or active use.
The links identify the exact source revisions inspected.

| Library                                                                                           | Observed stars | Source organization                                                                   | Pattern to reuse                                                 |
| ------------------------------------------------------------------------------------------------- | -------------: | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [Ky](https://github.com/sindresorhus/ky/tree/3541888878c4d303a8bc2ad61815f4e048f55a5d/source)     |         17,274 | `index.ts`, `core/`, `errors/`, `types/`, `utils/`                                    | Separate the public entry, request execution, errors, and types. |
| [Got](https://github.com/sindresorhus/got/tree/c196ad006b5c5c21717bafb93a384e68d2f33998/source)   |         14,972 | `index.ts`, `create.ts`, `core/`, `as-promise/`, `types.ts`                           | Give timeout and request responsibilities named modules.         |
| [Stripe](https://github.com/stripe/stripe-node/tree/e0d815903d05e7df4a16255e82d7a95a8ade8ce0/src) |          4,591 | `RequestSender.ts`, `Error.ts`, `Types.ts`, `autoPagination.ts`, `net/`, `resources/` | Separate pagination and HTTP execution from resource operations. |

Ky and Got expose public exports through their entry files.
Their entries also construct clients, so this proposal uses an even narrower entry for ACT.
Stripe separates HTTP execution and pagination, but its generated resource hierarchy exceeds this package's needs.

Ky uses XO, AVA, and TypeScript.
Stripe uses ESLint, Prettier, TypeScript, and Mocha.
These stacks support automated analysis and formatting, but they do not justify replacing tools that this project already uses.
The proposed layout uses flat files because the library currently has only three resource groups.

### Split by responsibility and preserve the public class

The proposed files are:

```text
src/
  index.ts             # Explicit public value and type exports
  client.ts            # ACTClient, private sessions, resource methods
  types.ts             # Existing public types and interfaces
  errors.ts            # ACTError and LabLifecycleError
  request.ts           # One HTTP request, timeout, cancellation, decoding
  pagination.ts        # Filter validation and complete list traversal
  operation-wait.ts    # Existing explicit operation polling
  lab-policy.ts        # LAB_STATES, eligibility, transitional states
  lab-lifecycle.ts     # Existing ensureLabRunning workflow
  validation.ts        # Existing shared value, URL, path, timeout guards
  cli-command.ts       # Existing CLI, with direct implementation imports
  cli.ts               # Existing executable entry
test/
  *.test.mjs           # Existing behavior suites and compatibility tests
  helpers.mjs          # Existing synthetic fetch and assertion helpers
```

`index.ts` will explicitly export the existing five runtime values and all current public types.
Runtime values are `ACTClient`, `ACTError`, `LabLifecycleError`, `LAB_STATES`, and `getLabActionAvailability`.
Internal helpers will not become public exports.
The package export map will retain its single root entry and existing CLI executable.

`types.ts` will contain the current public declarations, including the lifecycle and error types.
`errors.ts` will import those declarations with type-only imports.
Both error classes will have one runtime definition, preserving constructor identity and `instanceof` behavior.

The dependencies flow from `client.ts` into the focused helpers.
Helpers import types, errors, policy, or validation directly as needed.
No implementation module imports `index.ts`, `client.ts`, or a CLI module through a helper dependency.
`cli-command.ts` will import its implementation dependencies directly.
This direction avoids circular dependencies without a dependency injection framework or extra resource classes.

### Keep session ownership in ACTClient

`ACTClient` will retain its private token, API key, session version, fetch function, timeout, and workflow controllers.
The request helper will receive the request inputs through an internal call rather than a public client property.
No helper context will expose serializable credentials or add public state to the client.

The lifecycle wrapper will capture the current session and register its abort controller as it does today.
It will pass a request callback bound to the captured token and a guard for the captured session version.
The extracted workflow will retain cancellation listeners, deadline accounting, selected progress, and cleanup in `finally`.
Reconnect and disconnect will continue to abort active workflows and prevent later mutations.

Pagination will use the existing request path through a callback.
Operation waiting will call the existing `getOperation` path through a callback.
These helpers will retain their present session behavior rather than adopting the lifecycle workflow's stricter session binding.

### Preserve behavior during extraction

Move the existing logic before attempting local simplification.
Keep validation order, rejection behavior, request bodies, filters, timeout defaults, error fields, and progress order.
Direct mutations will retain one request without implicit reads or retries.

Keep the standalone operation wait separate from lifecycle orchestration.
The standalone wait returns completed failed operations, while the lifecycle workflow rejects them and observes the lab afterward.
Combining them during this refactor introduces unnecessary behavior risk.

### Extend the installed development tools

The proposed additions require no new npm dependencies.
Temporary command-line trials against the current source passed the compiler flags and type-import rule below.
The proposed entry-import restriction detected the current `cli-command.ts` import, which the refactor will replace.

| Tool         | Proposed change                                                        | Purpose                                                   |
| ------------ | ---------------------------------------------------------------------- | --------------------------------------------------------- |
| ESLint       | Enable `@typescript-eslint/consistent-type-imports`.                   | Mark imports that only supply types.                      |
| ESLint       | Restrict imports of `./index.js` and `../index.js` within `src/`.      | Keep internal modules from depending on the public entry. |
| TypeScript   | Enable `verbatimModuleSyntax`.                                         | Keep type-only imports explicit in emitted modules.       |
| TypeScript   | Enable `noUnusedLocals` and `noUnusedParameters`.                      | Find abandoned imports and arguments after extraction.    |
| TypeScript   | Enable `noImplicitReturns` and `noFallthroughCasesInSwitch`.           | Find missing returns and accidental switch fallthrough.   |
| EditorConfig | Add UTF-8, LF, two spaces, final newlines, and trailing-space removal. | Give supported editors the same defaults as Prettier.     |
| Node tests   | Add public export, declaration, and installed archive tests.           | Detect module wiring and packaging regressions.           |

The existing promise rules remain active.
Prettier remains the formatter, and the existing hooks continue to use ESLint, Prettier, and TypeScript.
`npm run check` remains the command used locally and by CI.
No replacement formatter, complexity threshold, arbitrary file-length rule, or import-sorting plugin is required.

### Test the package boundary

Capture the current runtime exports, public declarations, and client method signatures before moving code.
Add an export assertion and a TypeScript consumer test using the project's existing compiler-based documentation test pattern.
The consumer must import every public type and exercise representative client calls with the current strict compiler flags.
It must also reject implementation subpath imports that the package export map does not expose.

Add one archive test to the existing Node test suite.
Build first, then use `npm pack --ignore-scripts` to avoid recursive lifecycle work.
Install that archive in a temporary consumer with `--offline --ignore-scripts --omit=dev` after `npm ci` populates the npm cache.
Import the package, compile the consumer, and invoke `act --help` without ACT credentials or requests.
Remove temporary files in `finally` and retain the existing package file allowlist.

## Risks / Trade-offs

| Risk                                                                         | Mitigation                                                                              |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Lifecycle extraction changes token capture, progress order, or cancellation. | Retain the existing lifecycle suite and its exact request-sequence assertions.          |
| A re-export changes error identity or loses a public type.                   | Use one definition per error and compare the complete public surface.                   |
| Published declarations reference files absent from the archive.              | Compile and import from the installed archive outside the checkout.                     |
| Additional files increase navigation.                                        | Keep flat names and leave short endpoint methods in `client.ts`.                        |
| An offline archive installation lacks cached dependencies.                   | Populate the cache with `npm ci` before the suite and report cache failures separately. |

## Migration Plan

Capture the baseline and add compatibility tests before extracting implementation.
Move leaf modules first, then requests, pagination, operation waiting, lifecycle orchestration, and the public entry.
Apply the tool rules, update the development guide, and run the shared command.

Consumers retain their imports and method calls without migration.
The change requires no data migration, tenant mutation, version change, or publication.
If compatibility fails, revert the refactor before a release.

## Planning Validation

On December 4, 2026, `npm run check` passed on Node.js 24.23.0 with 106 tests and all seven OpenSpec items.
The run also passed ESLint, Prettier, TypeScript analysis, and the build.
The sandboxed CLI test process failed without a detailed assertion, while the same suite passed with normal child-process access.

The compiler flags and type-import rule passed separate temporary trials without changes to project configuration.
The entry-import restriction identified the expected current CLI import.
Implementation, Node.js 22 execution, remote CI, and live ACT testing remain outside this planning result.
