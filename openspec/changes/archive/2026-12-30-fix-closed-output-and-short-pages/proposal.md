# Proposal

## Why

An audit reproduced two failures against a local mock server.

- When the reader of the CLI output closes early, as in `act labs deploy lab-one --yes | true`, Node reports an unhandled `EPIPE` error. The CLI prints a stack trace, exits with status one after an accepted mutation, and never sends logout.
- When a page omits `pageSize` and holds fewer records than requested, the client advances by the requested size. It skips the records in between and reports no error.

## What Changes

- Ignore closed-pipe errors on CLI standard output and standard error, so the command finishes, logs out, and keeps its normal exit status. Other output errors still fail.
- Advance pagination by the number of returned records when the response omits `pageSize`. A reported `pageSize` keeps its existing effect.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `act-cli`: Finish and log out when the output reader closes early.
- `act-session`: Define pagination when a response omits `pageSize`.

## Impact

The change reaches the executable entry, pagination, their tests, the README, and two specifications.
It adds no dependencies and changes no public type.

The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
Earlier exploration observed responses that report `pageSize`. This change does not assume that every response does.
