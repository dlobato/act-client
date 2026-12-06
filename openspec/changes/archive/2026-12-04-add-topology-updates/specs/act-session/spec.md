# Spec Delta

## MODIFIED Requirements

### Requirement: Credential protection

The client MUST use HTTPS with certificate validation, reject tenant URLs with embedded credentials, and avoid redirects.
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

## ADDED Requirements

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
