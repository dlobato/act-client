# Design

## Context

See [the proposal](proposal.md) for the release scope.
The existing workflow calls `npm publish`, but the npm connection permits staging only.
This change replaces the direct publication decision in `add-npm-publishing` for automated releases.

## Goals / Non-Goals

GitHub uploads a tested release candidate, and the maintainer approves its public release through npm.
Implementation does not alter npm permissions, approve a package, or create a release tag.

## Decisions

Keep `.github/workflows/publish.yml` because npm trusts that exact filename.
Use `npm stage publish` with the existing public access, provenance, and registry arguments.
Name the workflow `Stage npm release` so a successful run does not imply public availability.
Keep the existing version gate, dependencies, checks, and Node.js 24/npm 11 setup.

Document that the owner leaves direct `npm publish` permission disabled.
After staging succeeds, the maintainer uses npm 11 to list, inspect, and approve the staged package.
Approval requires a maintainer login and two-factor authentication.
See [the npm staging reference](https://docs.npmjs.com/cli/v11/commands/npm-stage).

Set version `0.1.2` in the package and lockfile without creating a Git tag.
Document `npm version patch --no-git-tag-version` for future synchronized version changes.

## Risks / Trade-offs

A staged version remains unavailable until approval. The README identifies approval as a separate release step.
Staged and published versions reserve the same version number. The README explains how to inspect an existing stage after a retry.
Existing release tags retain their workflows. The maintainer must release `v0.1.2` from the merged commit.
Local dry runs cannot establish npm trust or complete approval. The first authorized release must establish that integration.
