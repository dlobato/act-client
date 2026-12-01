# Design

## Context

See [the proposal](proposal.md) for the release scope.
The package already exports JavaScript and declarations from `dist/`, provides the `act` executable, and limits packed files to `dist/`.
npm includes the README, package metadata, and license automatically.

## Goals / Non-Goals

Prepare a public package that works without a source checkout or development dependencies.
Keep the current package name, version, Node.js minimum, exports, and runtime dependency.
This work does not publish the package, change repository visibility, or add release automation.

## Decisions

Set `publishConfig.access` to `public` and `publishConfig.registry` to `https://registry.npmjs.org/`.
Remove `private: true`, which prevents publication.
Use the existing repository URL for npm links and add the owner-selected MIT license.

Use `prepack` to run the existing build command for both `npm pack` and `npm publish`.
Keep Husky in `prepare` for development installations.
Consumers install compiled files from npm and need no TypeScript compiler or Git hooks.

Use `act` in consumer examples and retain local build commands under development instructions.
Document manual publication so no credentials or release workflow enter the repository.

## Risks / Trade-offs

Public visibility exposes reachable Git history.
Inspect tracked files and reachable revisions for secrets, and record the scan limits.
Pattern matching cannot establish that every secret format is absent.

A successful source test does not prove that the packed files work.
Create a real archive, install it in a temporary consumer project, import the library, and run the installed CLI help.
Inspect the archive for unexpected files and install without development dependencies.

## Migration Plan

Complete local validation before the owner makes the repository public and publishes the selected version.
Before publication, Git can reverse this preparation.
After publication, corrections require a new npm version.
