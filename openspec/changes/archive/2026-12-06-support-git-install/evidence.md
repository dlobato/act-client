# Validation evidence

## Results

`npm run check` passed on Node.js 24.23.0 with npm 11.21.3.
ESLint, Prettier, TypeScript analysis, all 125 tests, and strict OpenSpec validation passed.
The package tests also passed on Node.js 22.14.0 with npm 10.9.2.
The process sandbox blocked child processes with `EPERM`, so the successful test runs used normal process access.

## Package behavior

The archive test ran normal `npm pack`, including `prepare`, and installed the result without consumer lifecycle scripts or development dependencies.
The archive contained only `LICENSE`, `README.md`, `package.json`, and compiled JavaScript and declarations under `dist/`.

The Git test copied the current source and build inputs into a temporary repository with its own commit on `main`.
It asserted that `dist/` and `node_modules/` did not exist before installation.
The consumer installed that repository through `git+file:` with lifecycle scripts enabled and development dependencies omitted from the consumer.
Both installation cases used npm offline mode.

Both consumers compiled the existing strict public API example, imported the public runtime exports, and ran `act --help`.
The example includes every public type and client method, including `updateTopology` and `getTopologyValidationFailure`.
Runtime assertions also covered both requested APIs and the restrictions on internal imports.

## Regression proof

A disposable copy ran the Git test with the original `prepare: husky` and `prepack: npm run build` scripts.
The test failed because TypeScript could not find `@dlobato/act-client` or its declarations.
The same disposable copy passed with the proposed scripts.
The proof did not modify the working manifest or create a commit in the project repository.

## Review and limitations

The final diff retains Husky, the public entry points, archive allowlist, dependencies, lockfile, version, and publication workflow.
No compiled output is tracked, no release is published, and ACTuator is unchanged.
The tests use synthetic values and make no ACT requests.
GitHub transport and authentication are outside the local Git test.
Git installation requires Git, enabled lifecycle scripts, and access to build dependencies.
The offline tests require the dependency cache populated by `npm ci`.
