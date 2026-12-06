# Proposal

## Why

npm prepares Git dependencies without running this package's `prepack` build.
A clean Git installation therefore lacks the JavaScript, declarations, and CLI that the package exposes from `dist/`.

## What Changes

- Build in `prepare` and retain Husky setup.
- Remove the redundant `prepack` build and retain npm archive and publication behavior.
- Document installation from GitHub `main` and the script behavior.
- Test a clean, isolated Git installation against the public runtime API, declarations, and CLI.

## Capabilities

### New Capabilities

- `act-package`: Install the public library and CLI from Git or an npm archive.

### Modified Capabilities

None. The REST API and CLI commands keep their existing behavior.

## Impact

The change reaches `package.json`, `README.md`, package tests, and OpenSpec artifacts.
It adds no dependencies and changes no package version, compiled source, or ACTuator files.
The tests use temporary repositories and synthetic values without ACT credentials.
No release or publication is part of this change.

The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This packaging change adds no API assumptions.
