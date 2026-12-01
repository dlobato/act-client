# Proposal

## Why

The project will become public and publish `@dlobato/act-client` to npm.
The package currently blocks publication, lacks a license, and documents installation only from a checkout.

## What Changes

- Add the MIT license selected by the owner.
- Remove the private package marker and set public access and the public npm registry for publication.
- Add repository, issue tracker, homepage, and license metadata.
- Build before npm packs the package, including publication from a fresh checkout.
- Document public library and CLI installation, development setup, and the manual release procedure.
- Inspect reachable Git history and test the packed package before release.

## Capabilities

### New Capabilities

None. This change covers distribution tools and documentation and sets `skip_specs: true`.

### Modified Capabilities

None. The ACT client and CLI keep their existing runtime behavior.

## Impact

The change reaches `package.json`, `package-lock.json`, `LICENSE`, and `README.md`.
It adds no dependencies or ACT API calls.
Repository visibility and npm publication remain separate release actions.

The API reference remains [Arista-ACT/actrac at 9992604a6e65b873e91cbedb84f9fd8298d1b092](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This distribution change adds no API assumptions.
