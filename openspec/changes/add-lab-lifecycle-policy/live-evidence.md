# Live lifecycle evidence

## Scope

The user separately authorized live tests with the repository's `.env` credentials on December 4, 2026.
The temporary harness loaded `ACT_BASE_URL` and `ACT_API_TOKEN` with Node.js `parseEnv()`.
It did not print credentials or retain raw resource responses.
All mutations targeted resources created for this run.
The harness did not change the five existing owned labs or the three existing owned topologies.

The client implementation was commit `ac9f5d1b1486dfea9e9ac0fe111a6616ffeb04ff`.
The run identifier was `act-client-lifecycle-20261204100036-18c941`.
The configured tenant has anonymized fingerprint `f914c0612813`.
Its `/rest/v1/openapi.json` reports API schema version `0.1.0`, which does not identify the backend build.
The schema defines numeric states and lifecycle endpoints without state preconditions.
It exposes no operation-cancellation endpoint.
The pinned actrac reference remains `9992604a6e65b873e91cbedb84f9fd8298d1b092`.

## Observations

Times below use UTC on December 4, 2026.

| Experiment                                        | Operation ID                       | Observed result                                                                                                                   |
| ------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Undeploy from Ready, 10:02:42                     | `9db1f35c640040bf95f98a9e02cff792` | The POST returned a Pending receipt. The operation completed as Failed, and the lab stayed Ready (`0`).                           |
| Ensure Running from Ready, 10:02:58–10:04:19      | `c81d961dffea46ee8fb90101eeb17c81` | One Deploy request completed. A fresh lab read reported Running (`2`), without Start.                                             |
| Stop Running, 10:05:33–10:06:42                   | `0cd5039253aa4ea38b653ec67ab16725` | The operation completed, and a fresh read reported Stopped (`4`).                                                                 |
| Ensure Running from Stopped, 10:06:43–10:07:04    | `9afe715433584838ae9a7b706944f2a9` | One Start request completed, and a fresh read reported Running (`2`).                                                             |
| Undeploy from Running, 10:09:27–10:10:33          | `47825c67c42e4eada67b19354dbc5c86` | The operation completed, and a fresh read reported Ready (`0`).                                                                   |
| Missing topology reference, from 10:07:21         | `d42471ed3901426cb4f686db60d2bb1a` | Creation succeeded, but deployment remained Running. The lab stayed Pending (`1`) with no devices during the bounded observation. |
| Delete healthy Ready lab, 10:13:38–10:13:42       | `40dd3b7cdfb3446091369b91c365d94d` | The operation completed, and an owner-filtered list confirmed absence.                                                            |
| Delete unallocated Pending lab, 10:13:43–10:13:47 | `5845418d5d894d1986a9fb76bb0240ed` | The operation completed, but subsequent exact reads and lists still returned the Pending lab.                                     |
| Delete disposable topology                        | `bc91f74a125c4aaea8c526d7aaa5ccb3` | The operation completed, and an owner-filtered list confirmed absence.                                                            |

The Ready-state failure contained this selected error text:

> Failed to undeploy lab. Must be in Stopped or Running state prior to undeploying.

The error record reported `error_code: 500` inside the failed operation result.
That code was not the HTTP status of the accepted POST.
This observation establishes rejection from Ready on the tested server.
The message advertises Stopped and Running as preconditions.
It does not directly exercise Failed (`9`), Deployment Failed (`10`), or Node Quota Reached (`11`).

Two preliminary topology operations failed before creating resources.
The server rejected the `small` instance size and a deliberately unavailable image version.
The valid test used one generic Ubuntu node with the supported `xlarge` size.
Its node credentials were generated in memory and were not copied from an existing topology.
Topology validation failures are not evidence for numeric lab failure states.

## Cleanup and remaining evidence

The healthy lab was `cdb67bef05f446a8826d7cde8298062c`.
Its VM was undeployed, and its lab record was deleted with absence confirmed.
The disposable topology was `60a306a6-91d1-5a46-b880-26ed894065c6`.
Its deletion and absence were confirmed after a fresh read found no lab references.

The missing-reference lab is `8c79c346099047febf1c09c77e443bc1`.
Its name is `act-client-lifecycle-20261204100036-18c941-missing-topology`.
It references the deliberately absent file `act-client-lifecycle-20261204100036-18c941-does-not-exist.yml`.
Its deployment operation remained Running, and the lab remained Pending with `devices: null`.
The completed Delete receipt did not establish absence.
Independent reads at 10:17:31, 10:20:04, and 10:40:50 UTC still returned that lab and the Running deployment operation.
That read confirmed the healthy lab and disposable topology were absent.
It also confirmed that all five original labs remained present with their original states.
The failure test observed the operation for five minutes and the lab for another minute without resubmission.
This discrepancy requires server investigation before cleanup can be declared complete.
The harness did not resubmit Deploy, retry Delete, or forge the lab state.

No experiment reached numeric states `9`, `10`, or `11`.
The harness did not exhaust quota or mutate another user's resources to force those states.
At the end of the live run, the original task 1.2 remained incomplete and the eligibility table was unchanged.
The user later approved the narrower library policy in [Lifecycle evidence](evidence.md#reviewed-policy-revision).
The revised task records that explicit decision rather than claiming complete cleanup evidence.
It permits a separate Deploy from Deployment Failed after topology validation, blocks Start and Stop, and keeps Undeploy unknown.
The Running workflow still stops on failure states without recovery.
Consumer adoption stays gated, and the retained Pending lab remains unresolved.
Live cancellation and connection replacement were not tested.
