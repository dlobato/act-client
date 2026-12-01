# @dlobato/act-client

This package will provide a TypeScript client for the ACT REST API.
ACTuator will use this client to manage ACT labs from a VS Code side panel.
The npm scope is `@dlobato`. The local folder name is `act-client`.

This bootstrap contains the package structure, TypeScript tooling, and OpenSpec workflows.
It does not implement API calls yet.
The package remains private during development.

Use Node.js 22.12.0 or later.
From this directory, install the dependencies and build the package:

```sh
npm ci
npm run typecheck
npm run build
npm run spec:check
```

The project pins TypeScript 5.9.3 and OpenSpec 1.16.0 as development dependencies.
The library has no runtime dependencies.

## Development workflow

OpenSpec records proposed behavior before implementation.
In Codex, use `$openspec-propose` to prepare a change.
Review the proposal, specification, design, and tasks.
Use `$openspec-apply-change` to start implementation after review.
After implementation and validation, use `$openspec-archive-change` to update the current specifications.

Run `npm run spec:check` to inspect the active changes and current specifications.
Run `npx --no-install openspec list` to list the changes.

## ACT API reference

The API reference is [actrac](https://github.com/Arista-ACT/actrac).
The initial proposal targets revision [9992604](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This reference client identifies the REST path as `/rest/v1`.
It exchanges an API key at `/auth/login` for a bearer token.

No live ACT tenant was used during bootstrap.
