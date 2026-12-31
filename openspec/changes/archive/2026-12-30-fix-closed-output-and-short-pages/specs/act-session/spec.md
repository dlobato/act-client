# Spec Delta

## MODIFIED Requirements

### Requirement: Complete paginated results

List requests MUST use `pageSize` and `offset`, preserve filters, and collect entries from `result`.
The client MUST stop on an empty result or a reached `total` and reject invalid pagination metadata.
When a nonempty page omits `pageSize`, the next offset MUST advance by the number of returned records.
It MUST use the filtered `total`, rather than `resource_total`, to determine completion.

#### Scenario: Server changes the page size

- WHEN ACT returns a positive `pageSize` that differs from the request
- THEN the next offset advances by that returned size and filters remain unchanged

#### Scenario: No total count

- WHEN ACT omits `total`
- THEN the client continues until ACT returns an empty result

#### Scenario: Filtered total differs from the tenant total

- WHEN ACT returns three matching records across pages with `total: 3` and `resource_total: 100`
- THEN the client returns those three records and stops at the filtered total

#### Scenario: A short page omits its size

- WHEN the client requests 200 records and ACT returns 100 with `total: 250` and no `pageSize`
- THEN the next request uses offset 100 and the client returns all 250 records
