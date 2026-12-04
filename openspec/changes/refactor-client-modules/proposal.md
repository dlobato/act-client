# Proposal

## Why

`src/index.ts` contains 679 lines that combine public types, errors, lifecycle policy, session management, HTTP requests, and resource methods.
Contributors need smaller files with clear responsibilities and automated rules that support those boundaries.

## What Changes

- Replace `src/index.ts` with explicit public exports and move implementation into focused modules.
- Keep `ACTClient` as the public class with its existing methods and private session state.
- Separate HTTP requests, pagination, operation waiting, lifecycle orchestration, policy, errors, validation, and public types.
- Preserve root imports, declarations, CLI behavior, request sequences, and all existing safety rules.
- Extend the installed ESLint and TypeScript tools with import and compiler rules.
- Add EditorConfig and automated tests for public exports, declarations, and the installed package.
- Document the module map and keep `npm run check` as the shared local and CI command.

## Capabilities

### New Capabilities

None. This pure refactor and tooling change sets `skip_specs: true`.

### Modified Capabilities

None. The six current specifications retain their requirements and scenarios.

## Impact

The change reaches `src/`, relevant tests, `tsconfig.json`, `eslint.config.mjs`, `.editorconfig`, `package.json`, and the development guide in `README.md`.
The existing CI workflow continues to call `npm run check`.
The proposal requires no new runtime or development dependency and no version or release change.

The comparison uses Ky, Got, and Stripe source revisions and GitHub popularity observations recorded in [design.md](design.md).
It uses their organization patterns rather than their complete architectures or tool stacks.
The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This refactor adds no API assumptions or live ACT requests.
