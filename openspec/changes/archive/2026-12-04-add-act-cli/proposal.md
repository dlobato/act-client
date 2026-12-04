# Proposal

## Why

Users need a terminal interface to manage ACT labs and exercise the TypeScript client.
Environment files let users select a tenant and supply credentials without putting secrets in command arguments.

## What Changes

- Add an `act` executable to the existing package, with resource-first commands for labs, existing topologies, and operation status.
- Read `ACT_URL` and `ACT_API_KEY` from the environment and an optional `.env` file in the current directory.
- Support `--env-file <path>` for a different environment file, with existing environment variables taking precedence.
- Default resource lists to the authenticated user and support explicit tenant-wide lists through `--all`.
- Show selected fields as tables or JSON, without dumping raw resource records.
- Require confirmation before lab mutations and support `--yes` for scripts.
- Exercise command behavior through offline tests that call the public client API.

The CLI uses existing client methods and adds no API endpoints.
Commander provides command routing, generated help, and argument validation as the sole runtime dependency.
Node.js provides environment-file parsing without a dotenv dependency.
Interactive menus, saved sessions, credential persistence, raw response output, operation polling, and automatic retries remain outside this change.

## Capabilities

### New Capabilities

- `act-cli`: Terminal commands, environment-file loading, output, mutation confirmation, and command failures.

### Modified Capabilities

None. The library retains its existing behavior and does not load environment files.

## Impact

Implementation adds a CLI entry point, Commander, executable metadata, Node.js development types, offline tests, and usage documentation.
The package remains private and keeps its existing library export.
The Git ignore rules already exclude `.env` and `.env.*` files.
Documentation will use placeholders rather than a tracked credential file.

The API reference remains [actrac revision 9992604](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092), version 2.1.0.
This proposal reuses the reference recorded by `add-act-rest-client`.
It does not claim a newer API review.
Offline tests require no ACT credentials or tenant access.
Live lab mutations require separate, explicit authorization and a disposable lab.
