# Implementation evidence

## Scope

The implementation adds `updateTopology`, `getTopologyValidationFailure`, and explicitly accessed HTTP 422 diagnostics.
It preserves existing return types and operation waiting behavior and adds no dependencies.
The API reference is Arista-ACT/actrac revision `9992604a6e65b873e91cbedb84f9fd8298d1b092`.
Review compared the implementation with the pinned `update_topology` method in `actrac/api.py`, lines 289–329.

## Automated coverage

`npm run check` passes with 124 tests on Node.js 24.23.0.
The gate includes lint, formatting, types, compiled README examples, packed installation, runtime tests, and strict OpenSpec validation.

The new coverage includes:

- Encoded IDs, local shape rejection, exact content-only bodies, response preservation, and absence of hidden requests or retries.
- Complete multiline topology errors, node and field references, unknown result fields, conservative recognition, and failed operation waiting.
- Selected HTTP 422 fields, issue order, numeric paths, immutable copies, and malformed entries, including sparse caller-provided arrays.
- Byte limits, multibyte text, chunked streams, misleading Content-Length, JSON media types, malformed bodies, and body read failures.
- Timeout, cancellation, reader cleanup, existing constructor compatibility, and exclusion of diagnostics from automatic error output.
- Public runtime exports, strict consumer types, and an isolated packed installation.

## Live acceptance

The test used `.env` credentials on 2026-12-04 and the built public package API.
It created one disposable topology with synthetic node data and a generated password kept only in process memory.
It created no labs and deployed no resources.

| Test                     | Observed result                                                                                                             |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Creation                 | The operation changed from Pending to Completed.                                                                            |
| Valid content update     | The operation completed. A fresh exact-ID read matched the submitted document and showed an increased version.              |
| Identity and metadata    | ID, pathname, creator, name, and description stayed unchanged.                                                              |
| Empty nodes              | PATCH returned a pending operation. It completed with Failed and the expected `nodes` error.                                |
| Multiple invalid fields  | The operation failed with references to `probe1:instance_type`, `probe1:ip_addr`, and `probe1:node_type`.                   |
| Error preservation       | The helper returned the original nested result with its full text and `error_code: 500`.                                    |
| Rejected update contents | Fresh reads after both invalid updates preserved the saved document and version.                                            |
| Cleanup                  | Deletion completed. The exact topology returned HTTP 404, and the owner-filtered name query returned no matching resources. |

The test retained only selected outcomes and temporary resource identifiers outside the repository.
It retained no credentials or raw topology responses in logs or fixtures.
HTTP 422 diagnostic coverage uses synthetic transport responses because local guards reject the malformed `file` request before transmission.

## Review and limits

Review covered the complete implementation, public exports, documentation, both delta specs, and the pinned upstream source.
It found and corrected a sparse-array edge case in direct `ACTError` construction.
No unresolved implementation findings remain.

The work does not establish a standalone REST validator or an atomic conflict guard.
It does not establish update behavior for deployed labs, running labs, or subsequent deployments.
The package was not published, and ACTuator was not changed.
