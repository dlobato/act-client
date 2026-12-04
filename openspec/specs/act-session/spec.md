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

The client MUST use HTTPS with certificate validation, reject tenant URLs with embedded credentials, and avoid redirects.
It MUST exclude API keys, tokens, and raw response bodies from generated errors and serialization of client state.

#### Scenario: Redirected authentication

- WHEN ACT returns a redirect during authentication
- THEN the client fails without sending credentials to the redirect destination

#### Scenario: Error response contains nested credentials

- WHEN ACT rejects a request with a response body that contains nested passwords
- THEN the generated error excludes the response body and those passwords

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

### Requirement: No automatic mutation retries

The client MUST send each requested mutation at most once.

#### Scenario: Service rejects a mutation

- WHEN ACT returns HTTP 503 for a lab creation request
- THEN the caller receives the failure and the client does not repeat the request
