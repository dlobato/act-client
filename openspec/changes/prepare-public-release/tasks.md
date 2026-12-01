# Tasks

## 1. Release preparation

- [x] 1.1 Add MIT licensing, public npm metadata, and the build hook. Document registry installation and manual publication. Inspect the package preview and run the README example tests.

## 2. Release validation

- [x] 2.1 Run `npm run check`, inspect reachable history for common secret formats, and install a real archive without development dependencies. Assert that the library import and installed CLI help work. Record results and remaining release actions.

## Validation results

- `HUSKY=0 npm ci` installed all locked dependencies successfully.
- `npm run check` passed lint, formatting, types, all 66 offline tests, the build, and all four active OpenSpec changes.
- `npm pack` rebuilt an absent `dist/` through `prepack`. Archive assertions found exactly nine expected files, public metadata, the matching MIT license, and the executable header.
- An isolated consumer installed the archive with `--omit=dev`. Assertions exercised the library exports and client construction without ACT requests. Local and global installations both ran CLI help successfully.
- `npm audit --omit=dev` reported zero vulnerabilities. The full audit reported two critical development-only entries through OpenSpec and `cross-spawn`.
- A bounded scan inspected eight reachable Git revisions for private keys, common token formats, credential URLs, and environment files. The credential URL matches contained synthetic test values.
- `git diff --check` passed. The final dependency versions remain unchanged.

The development advisory concerns Windows batch-file command injection: [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m).
It does not affect the published runtime dependency tree.
This release preparation leaves the existing development dependencies unchanged.
The history scan cannot establish that every possible secret format is absent.

The initial sandbox run blocked the existing CLI subprocess test with `EPERM`.
The complete suite passed outside that restriction.
No live ACT calls, npm publication, or repository visibility changes ran.

## Workflow follow-up

- Make the repository public and publish to npm when the owner requests those actions.
- Keep this change active for review.
