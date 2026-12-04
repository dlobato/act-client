# Design

## Context

See [the proposal](proposal.md) for the release scope.
The package already selects public npm access and builds through `prepack`.
The existing checks workflow supplies pinned checkout and Node.js actions.

## Goals / Non-Goals

Publish a tested stable release through one GitHub-hosted job.
Package version changes, prerelease publication, repository visibility changes, and npm account changes remain outside this implementation.

## Decisions

### Release event

Run on `release: published` and skip releases marked as prereleases.
This event makes publication an explicit maintainer action.
Draft releases and tag pushes alone do not publish the package.
Check out the release tag and require `v<package.json version>`.
Reject prerelease package versions and require both lockfile version fields to match.
Pass the tag through an environment variable so release text never becomes shell code.

### Authentication and runtime

Use npm trusted publishing through OpenID Connect, which supplies short-lived identity tokens.
Give the job `contents: read` and `id-token: write` permissions.
Disable persisted checkout credentials and reuse the existing action revisions.
Use Node.js 24 and install npm 11 explicitly because trusted publishing requires npm 11.5.1 or later.
Use a GitHub-hosted runner because npm does not support this authentication on self-hosted runners.
A stored npm publishing token adds secret rotation work and is unnecessary after initial setup.

The owner must configure the npm trusted publisher for `dlobato/act-client` and `publish.yml` before an automated release.
If the package does not exist, the owner must publish its first version manually before configuring that publisher.
The README retains the manual commands for this initial publication.
See [the npm trusted publishing documentation](https://docs.npmjs.com/trusted-publishers/) for the external requirements.

### Publication gate

Run locked installation, the shared `npm run check` command, and a package preview before `npm publish`.
The existing `prepack` hook builds the published files.
Public access, the npm registry, and provenance are explicit in the publication command.
Provenance records where the package builds and requires a public repository for this workflow.
Serialize publication jobs without canceling a publication already in progress.

## Risks / Trade-offs

Incorrect or missing npm trust prevents publication. Document the exact owner, repository, and workflow filename.
The first successful trusted publication must occur within two days of creating the npm connection, or the connection expires.
An existing npm version cannot be overwritten. Each release needs a new version and matching tag.
Local tests cannot exercise GitHub identity tokens. The first authorized release must establish that external integration.

## Migration Plan

Merge the workflow, complete the documented npm setup, and publish a stable GitHub release for a new version.
Disable the workflow to stop later automated publication.
A published package version requires a new version for corrections.
