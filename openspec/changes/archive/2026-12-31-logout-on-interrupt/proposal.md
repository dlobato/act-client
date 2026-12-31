# Proposal

## Why

Ctrl-C kills the CLI before it logs out, so the session token stays valid until ACT expires it.
`operations wait` can run for 30 minutes, which makes an interruption likely.

## What Changes

- Cancel the active request, wait, or prompt on the first Ctrl-C (`SIGINT`), log out if a login succeeded, and then end by the same signal.
- Let a second Ctrl-C end the process immediately.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `act-cli`: Log out after an interrupted command.

## Impact

The change reaches the executable entry, the CLI commands, their tests, the README, and the CLI specification.
It uses the cancellation that the library already supports, adds no dependencies, and does not change the library.
Other signals, such as `SIGTERM`, keep their existing behavior.

The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This change adds no API assumptions.
