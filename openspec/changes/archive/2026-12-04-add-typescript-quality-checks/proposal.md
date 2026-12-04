# Proposal

## Why

The package has strict TypeScript analysis and offline tests, but no shared lint rules, formatter, commit hooks, or GitHub Actions workflow.
Contributors need the same automated standards locally and on pull requests.

## What Changes

- Add ESLint for TypeScript and JavaScript, with type-aware rules for unsafe Promise use in TypeScript.
- Add Prettier and apply its format to existing supported files.
- Add Husky and lint-staged so commits format and lint staged files, then analyze TypeScript types.
- Add one command for lint, format, types, offline tests, build, and strict OpenSpec validation.
- Run that command on pull requests to `main` and pushes to `main` through GitHub Actions.
- Document installation, local commands, and the commit workflow.

## Capabilities

### New Capabilities

None. This change adds development tools only and sets `skip_specs: true`.

### Modified Capabilities

None. The ACT client API and request contracts stay the same.

## Impact

The change reaches `package.json`, the lockfile, tool configuration, Git hooks, GitHub Actions, and development documentation.
Existing source files, tests, and documents receive mechanical formatting changes.
All new dependencies are development dependencies, and the package keeps its Node.js 22.12.0 minimum.

The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This tooling change adds no API assumptions or live ACT requests.
