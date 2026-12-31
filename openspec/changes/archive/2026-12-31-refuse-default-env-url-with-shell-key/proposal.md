# Proposal

## Why

The CLI resolves `ACT_URL` and `ACT_API_KEY` independently.
When a user exports only `ACT_API_KEY` and runs `act` in a folder they do not control, that folder's `.env` can supply `ACT_URL`.
The CLI then sends the user's key to a server that the folder chose.

## What Changes

- **BREAKING**: Refuse to combine `ACT_API_KEY` from the environment with `ACT_URL` from the default `.env`. The command exits two before any request.
- Keep that combination when the user names the file with `--env-file`.
- Keep `ACT_URL` from the environment with `ACT_API_KEY` from a file, because the user's own environment selects the server.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `act-cli`: Restrict which sources can supply the tenant URL for an environment API key.

## Impact

The change reaches CLI credential resolution, its tests, the README, and the CLI specification.
Users who export only the key must also export `ACT_URL` or pass `--env-file .env`.
It adds no dependencies and does not change the library.

The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This change adds no API assumptions.
