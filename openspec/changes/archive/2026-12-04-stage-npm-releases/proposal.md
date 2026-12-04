# Proposal

## Why

npm rejects the release workflow because the trusted publisher permits staging but does not permit direct publication.
The owner wants manual approval before publication and requests package version `0.1.2`.

## What Changes

- Stage each tested stable release with `npm stage publish`.
- Document the npm permission and manual approval with two-factor authentication.
- Update `package.json` and both lockfile version fields to `0.1.2`.

## Capabilities

### New Capabilities

None. This distribution tooling change sets `skip_specs: true`.

### Modified Capabilities

None. The ACT client and CLI retain their runtime behavior.

## Impact

The change reaches `.github/workflows/publish.yml`, `README.md`, `package.json`, `package-lock.json`, and this OpenSpec change.
It retains the release gate, quality tasks, npm registry, public access, provenance, and trusted-publisher filename.
It adds no dependencies and does not stage, approve, or publish a real package during implementation.

The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This distribution change adds no API assumptions.
