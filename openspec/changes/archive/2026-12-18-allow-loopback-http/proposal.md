# Proposal

## Why

ACTuator development needs a local mock ACT server on machines without ACT access.
VS Code's extension host checks HTTPS against system certificates only, so a mock with a locally generated certificate authority cannot be reached without changing VS Code settings.
Plain HTTP to a loopback address never leaves the machine, so it adds no exposure for credentials in transit.

## What Changes

- Accept `http://` tenant origins whose host is exactly `localhost`, `127.0.0.1`, or `[::1]`.
- Keep HTTPS as the default for tenants without a scheme and reject plain HTTP for every other host.
- Update the CLI usage error and README.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `act-session`: Add loopback development tenants that may use plain HTTP.

## Impact

The change reaches tenant URL validation, the CLI error text, session tests, the README, and the session specification.
It adds no dependencies and changes no request, response, or REST contract.

The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This change adds no API assumptions.
