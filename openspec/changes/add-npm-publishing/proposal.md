# Proposal

## Why

The package supports manual npm publication, but GitHub releases do not publish it.
A release workflow will run the existing quality tasks before publication.

## What Changes

- Publish stable GitHub releases whose tags match the package version.
- Use npm trusted publishing without a stored npm token.
- Document the initial npm setup and release procedure.

## Capabilities

### New Capabilities

None. This distribution tooling change sets `skip_specs: true`.

### Modified Capabilities

None. The ACT client and CLI retain their runtime behavior.

## Impact

The change reaches `.github/workflows/publish.yml`, `README.md`, and this OpenSpec change.
It reuses the existing package metadata, build hook, quality tasks, and pinned GitHub actions.
It adds no package dependencies and does not publish a package during implementation.

The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This workflow adds no API assumptions.
