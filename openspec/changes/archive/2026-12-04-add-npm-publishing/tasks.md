# Tasks

## 1. Release workflow

- [x] 1.1 Add the stable-release publishing workflow and document npm setup. Parse the workflow and exercise its version gate with matching, mismatched, prerelease, and hostile tag inputs.

## 2. Integration validation

- [x] 2.1 Run the shared quality tasks and package preview. Assert that the preview includes only public package files and record local results and external limits.

## Validation results

Validation ran on 2026-12-01 with Node.js 22.14.0 and npm 10.9.2.

- `HUSKY=0 npm run check` passed lint, formatting, types, all 66 offline tests, the build, and all five active OpenSpec changes.
- YAML assertions passed for the release event, prerelease exclusion, explicit tag checkout, permissions, concurrency, pinned actions, runtime, and publication order.
- The workflow version gate passed seven probes: a matching stable release, a wrong tag, a missing tag prefix, a prerelease, two lockfile mismatches, and hostile tag text.
- `HUSKY=0 npm pack --dry-run --json --cache /tmp/act-client-npm-cache` ran the build hook. Archive assertions found exactly nine expected public files.
- `git diff --check` passed.

The sandbox blocked child processes in an existing CLI test.
The full suite passed when rerun with the required execution permission.
No live ACT requests, npm publication, GitHub releases, or external account changes ran.
Node.js 24, npm 11, and GitHub identity authentication remain untested locally.

## Workflow follow-up

- Merge the workflow and complete the README instructions for npm trusted publishing.
- Inspect the first authorized automated release for the GitHub authentication result and the published npm version.
- Keep this change active for review before archiving.
