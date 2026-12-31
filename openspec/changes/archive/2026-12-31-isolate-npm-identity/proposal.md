# Proposal

## Why

The release job can request the short-lived identity token that npm trusts for staging.
The same job installs and runs every development dependency, so a compromised one could request that token and stage any package version.

## What Changes

- Build, check, and pack the release in a `build` job without the `id-token` permission.
- Stage the packed file in a separate `publish` job that has the permission but checks out no source code and installs no project dependencies.
- Test that the permission stays out of the `build` job.

## Capabilities

### New Capabilities

None. This distribution tooling change sets `skip_specs: true`.

### Modified Capabilities

None. The ACT client and CLI retain their runtime behavior.

## Impact

The change reaches `.github/workflows/publish.yml`, the package tests, and the README.
It retains the release gate, the checks, provenance, manual approval, and the workflow filename and empty environment that the npm trusted publisher expects.

A compromised development dependency could still alter the packed file, so the review before approval remains necessary.

The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This distribution change adds no API assumptions.
