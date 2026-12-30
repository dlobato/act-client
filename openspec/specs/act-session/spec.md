# act-session Specification

## Purpose

Provide authenticated access to the ACT REST API with predictable request failures and complete paginated results.

## Requirements

### Requirement: API key authentication

The client MUST exchange an API key at `POST /rest/v1/auth/login` and require a nonempty token before authenticated requests.

#### Scenario: Successful login

- WHEN the caller connects with an API key and ACT returns a token
- THEN the login body contains `api_key` and subsequent requests use `Authorization: Bearer <token>`

#### Scenario: Login without a usable token

- WHEN login returns a missing, empty, or nonstring token
- THEN the connection fails and the client retains no authenticated session

### Requirement: Session metadata

After authentication, the client MUST return available `user_name` and `expiration` values without the bearer token.
It MUST include only a nonempty string `user_name` and a finite numeric `expiration`, without conversion.
Missing or unusable metadata MUST NOT fail an otherwise valid login.

#### Scenario: Login includes session metadata

- WHEN login returns a usable token, a nonempty string `user_name`, and a finite numeric `expiration`
- THEN the connection result includes those metadata values unchanged and excludes the bearer token

#### Scenario: Login omits session metadata

- WHEN login returns a usable token without either metadata field
- THEN the connection succeeds and returns an object without those metadata fields

#### Scenario: Login includes unusable metadata

- WHEN login returns a usable token with an empty or nonstring `user_name`, or a nonnumeric or nonfinite `expiration`
- THEN the connection succeeds and omits each unusable metadata field

### Requirement: Session termination

The client MUST send authenticated logout to `POST /rest/v1/auth/logout` and clear its local token even when logout fails.

#### Scenario: Logout fails

- WHEN ACT rejects logout
- THEN the caller receives the failure and later authenticated requests require a new connection

### Requirement: Credential protection

The client MUST use HTTPS with certificate validation except for loopback development tenants, reject tenant URLs with embedded credentials, and avoid redirects.
It MUST exclude API keys, tokens, and response contents from automatic error output and serialization of client state.
Explicit HTTP validation diagnostics MUST follow the bounded diagnostic contract and MUST NOT retain raw response bodies.

#### Scenario: Redirected authentication

- WHEN ACT returns a redirect during authentication
- THEN the client fails without sending credentials to the redirect destination

#### Scenario: Error response contains nested credentials

- WHEN ACT rejects a request with a response body that contains nested passwords
- THEN the generated error excludes the response body and those passwords from automatic output

#### Scenario: Explicit diagnostics contain sensitive text

- WHEN a caller explicitly reads HTTP validation diagnostics whose selected messages contain sensitive values
- THEN `String(error)`, `error.stack`, `JSON.stringify(error)`, and default inspection exclude those values
- AND the client does not log diagnostic contents or attach the raw body as a cause

### Requirement: Loopback development tenants

The client MAY use plain HTTP only when the tenant host is exactly `localhost`, `127.0.0.1`, or `[::1]`.
It MUST reject plain HTTP for every other host and MUST use HTTPS for a tenant without a scheme.

#### Scenario: Local development server

- WHEN the caller supplies `http://localhost:8443`
- THEN the client sends requests to `http://localhost:8443/rest/v1`

#### Scenario: Remote plain HTTP tenant

- WHEN the caller supplies `http://act.example.test`
- THEN the client rejects the tenant before sending a request

### Requirement: Bounded and cancellable requests

Each request MUST have a positive finite timeout with a default of 90 seconds.
Callers MUST be able to cancel a request.

#### Scenario: Request exceeds its timeout

- WHEN the request or response body exceeds the configured timeout
- THEN the request fails with a timeout error

#### Scenario: Caller cancels a request

- WHEN the caller aborts a request
- THEN the request fails without an automatic retry

### Requirement: Explicit response failures

The client MUST reject HTTP failures, including 404, and malformed JSON responses.
It MUST accept successful HTTP status codes and represent an empty successful body as no result.
Generated HTTP errors MUST identify the method, API path, and status.

#### Scenario: Missing resource

- WHEN ACT responds with HTTP 404
- THEN the caller receives an error instead of an empty successful object

#### Scenario: Successful empty response

- WHEN ACT responds with HTTP 204
- THEN the request succeeds without a JSON parsing failure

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

### Requirement: No automatic mutation retries

The client MUST send each requested mutation at most once.

#### Scenario: Service rejects a mutation

- WHEN ACT returns HTTP 503 for a lab creation request
- THEN the caller receives the failure and the client does not repeat the request

### Requirement: Structured HTTP validation diagnostics

HTTP 422 errors MUST expose usable validation issues through an explicit readonly accessor.
Each issue MUST contain only `loc`, `msg`, and `type` from a valid entry in the response's `detail` array.
The client MUST preserve usable entries in order and omit invalid entries and all other fields.
Other HTTP failures MUST keep their existing behavior without diagnostic contents.

#### Scenario: A request field has an invalid type

- WHEN HTTP 422 returns a detail entry with `loc: ["body", "file"]`, `msg: "Input should be a valid dictionary"`, and `type: "dict_type"`
- THEN the caller can read those fields unchanged through `error.validationIssues`
- AND the error retains code `http`, method, API path, status 422, and its generic message

#### Scenario: Discard unsafe fields

- WHEN a usable HTTP 422 issue also contains `input`, `ctx`, `url`, or unknown fields
- THEN the exposed issue contains only `loc`, `msg`, and `type`
- AND the error retains none of the discarded values

#### Scenario: Mixed usable and malformed issues

- WHEN an HTTP 422 detail array includes usable and malformed entries
- THEN the accessor returns only entries with an array location of strings or safe integers and nonempty string messages and types
- AND it preserves location segments and issue order without conversion

#### Scenario: No usable diagnostics

- WHEN the HTTP response is not 422 or its body has no usable detail entries
- THEN `error.validationIssues` is undefined
- AND the caller still receives the normal HTTP error

### Requirement: Bounded HTTP diagnostic reading

The client MUST accept diagnostic JSON bodies of at most 65,536 received bytes under the existing timeout and cancellation limits.
It MUST stop reading when the body exceeds this limit.
It MUST expose no diagnostics from oversized, unsupported, unreadable, or malformed bodies.
Those bodies MUST preserve the HTTP failure unless a request timeout or caller cancellation occurs.

#### Scenario: Oversized or unsupported body

- WHEN HTTP 422 returns more than 65,536 bytes or a body without a supported JSON content type
- THEN the client stops reading and releases the body without retaining diagnostics
- AND it reports the HTTP error without retrying the request

#### Scenario: Response metadata understates the body size

- WHEN an HTTP 422 response declares a small Content-Length but sends more than 65,536 bytes
- THEN the client enforces the limit from received bytes and exposes no partial diagnostics

#### Scenario: Diagnostic reading exceeds the request limit

- WHEN the caller cancels or the request timeout expires during HTTP 422 body reading
- THEN the client reports the corresponding abort or timeout error
- AND it releases the response body and does not retry the request
