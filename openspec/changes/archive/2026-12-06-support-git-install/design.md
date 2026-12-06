# Design

## Context

See [proposal.md](proposal.md) for the installation failure and scope.
The package exposes `dist/index.js`, `dist/index.d.ts`, and `dist/cli.js`.
The existing package test installs a prebuilt archive and reuses a strict TypeScript consumer.

## Decisions

Run `husky && npm run build` in `prepare` and remove `prepack`.
npm runs `prepare` for Git dependencies, source installations, packing, and publication.
One build location covers these paths and retains the existing Husky command.
Committing `dist/` or retaining two build scripts adds unnecessary maintenance.

Extend the existing package test with a Git installation case and reuse its consumer assertions.
Copy the current source and build inputs into a temporary repository, then commit only that temporary snapshot.
Assert that the snapshot has no `dist/` or `node_modules/` before npm installs it through `git+file:`.
Use npm offline mode and cached dependencies from `npm ci` to avoid GitHub and registry access during tests.
Run lifecycle scripts for the Git install and normal archive packing.
Use synthetic API values and the existing strict consumer, including both requested topology APIs.

## Risks / Trade-offs

Git installations need Git, enabled lifecycle scripts, and access to build dependencies.
The local Git fixture exercises npm preparation without testing GitHub authentication or transport.
An empty npm cache cannot support the offline regression test, so contributors must first run `npm ci`.
Direct production-only installation of the source checkout lacks the development compiler, as Git preparation requires development dependencies.

## Migration Plan

No version or lockfile dependency change is required.
Consumers can select GitHub `main` after the change reaches that branch.
Reverting the script change restores the prior packaging behavior.
