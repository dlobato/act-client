# Design

## Context

See [the proposal](proposal.md) for the motivation and scope.
The package uses npm, strict TypeScript, ESM, Node.js tests, and OpenSpec.
Source lives in `src/`, and offline tests use JavaScript modules in `test/`.

## Goals / Non-Goals

Use standard tools and one shared command for local work and continuous integration.
Continuous integration runs automated tasks on GitHub.
Keep runtime dependencies and ACT behavior unchanged.
Do not add deployment, publication, live ACT tests, or repository protection rules.

## Decisions

Use ESLint 9 with the recommended JavaScript and TypeScript rules.
ESLint 10 requires a newer Node.js version than this package promises.
Enable type-aware `no-floating-promises` and `no-misused-promises` rules for source files through the existing TypeScript project.
Use the existing `typecheck` script for strict compiler analysis.
This avoids a second static analysis service or overlapping style rules.

Use Prettier with a 120-character line width to retain the existing compact style.
Exclude generated files, local agent files, lockfile formatting, and credential files.
Apply formatting once so the initial automated run passes.

Use Husky 9 through npm's `prepare` lifecycle and lint-staged 16 for staged files.
The latest lint-staged requires a newer Node.js version, so pin a compatible release.
Run ESLint fixes and Prettier serially to avoid concurrent edits to staged files.
Then run full source type analysis without passing staged filenames to TypeScript.
Keep full tests and OpenSpec validation in `npm run check` and GitHub Actions.
Contributors can run `npm run format` for the entire repository.

Use one GitHub Actions job on pull requests targeting `main` and pushes to `main`.
Test Node.js 22.12.0 and Node.js 24 to cover the minimum and a newer LTS release.
Install locked dependencies with `npm ci`, then run `npm run check`.
Set `HUSKY=0` in continuous integration because the runner creates no commits.
Give the workflow read-only repository permissions, pin actions to commit revisions, and use a timeout.
Pull requests use `pull_request`, which does not grant untrusted code access to repository secrets.

## Risks / Trade-offs

The first formatter run changes source and test layout.
Compare parsed source trees and run the existing offline tests to detect behavior changes.

Git hooks run only after dependency installation and contributors can bypass them.
GitHub Actions repeats the full analysis, but requiring success before merge needs separate repository protection rules.

npm marks ESLint 9 as unsupported.
This release retains compatibility with the current Node.js minimum, while ESLint 10 requires at least Node.js 22.13.0 on that release line.
A future runtime update can move the linter to ESLint 10.

The existing OpenSpec dependency uses `cross-spawn` 7.0.6.
npm reports a Windows command injection advisory for that version.
This change leaves the existing dependency contract unchanged and records the advisory for separate remediation.

## Migration Plan

Contributors run `npm ci` after updating their branch to install the tools and activate the hook.
Reverting this tooling commit restores the earlier development workflow.
