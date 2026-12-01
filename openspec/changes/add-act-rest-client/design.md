# Design

## Context

See [the proposal](proposal.md) for the product goal and scope.
The package currently contains an empty ESM entry point, strict TypeScript tooling, and OpenSpec.
ACTuator will be the first consumer through a future VS Code side panel.

The API reference is [actrac at 9992604](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
Its `client.py` defines authentication and the `/rest/v1` prefix.
Its `api.py` defines pagination, lab actions, topology retrieval, and operation status.
The reference does not provide complete resource schemas.

## Goals / Non-Goals

The client provides asynchronous API calls that the side panel can cancel during refresh or connection changes.
The extension owns VS Code commands, views, credential storage, action confirmations, and refresh scheduling.
The client does not import VS Code or persist credentials.

## Decisions

Use one `ACTClient` with `connect`, `disconnect`, and direct resource methods.
A separate service layer or API wrapper adds no behavior for this package.
Use camelCase method names and preserve ACT field names in request objects and responses.

Use native `fetch`, `URL`, and abort signals on Node.js 22.12.0 or later.
Inject a fetch implementation for offline request tests.
Axios and an HTTP abstraction are unnecessary for these endpoints.

Require a tenant origin and append `/rest/v1` once.
A hostname without a scheme receives `https://`.
Reject plain HTTP, URL credentials, query strings, fragments, and nonroot paths.
Keep certificate validation enabled and reject redirects.
The Python client's disabled certificate validation is not part of the proposed behavior.

Keep API keys and tokens in private instance fields.
Exchange `{api_key}` for `token`, then send a bearer token with authenticated requests.
Require an explicit connection before resource requests.
Clear the token after logout even when the server rejects logout.

Use one request helper for authentication, headers, JSON parsing, timeout, and cancellation.
Use a default timeout of 90 seconds that covers response body reads.
Generate HTTP errors with status, method, and path, without credentials or raw response bodies.
Accept successful status codes, return no result for an empty body, and reject invalid JSON.
The Python client's silent empty responses for 404 or invalid JSON are not part of the proposed behavior.

List labs and topologies through a shared pagination helper.
Preserve all filters and use the server's positive page size to advance the offset.
Stop on an empty page or a reached total.
Reject malformed pagination values to prevent an endless request loop.

Accept typed request objects and preserve explicit empty descriptions during updates.
Expose state constants from actrac, including Ready as zero.
Encode resource IDs and reject empty IDs or path dot segments.
Reject empty update objects before sending a request.

Return resource records as `Record<string, unknown>` until evidence supports narrower response models.
Keep API field names and retain unknown fields.
This avoids asserting required fields that the reference does not define.
The future extension must narrow response fields before it uses them.

Use the endpoint contracts below.
Each path is relative to `/rest/v1`.

| Purpose | Method and path | Contract |
| --- | --- | --- |
| Session | POST `/auth/login`, POST `/auth/logout` | Login body has `api_key`; login returns `token` |
| Lab list and creation | GET, POST `/labs` | Creation has `name`, `description`, `topology_definition` |
| Lab details and changes | GET, PATCH, DELETE `/labs/{id}` | Patch accepts `name` and `description` |
| Lab actions | POST `/labs/{id}/{action}` | Actions are deploy, undeploy, start, and stop |
| Existing topologies | GET `/topologies`, GET `/topologies/{id}` | Preserve `topology_pathname` for lab creation |
| Operation status | GET `/operations/{id}` | Preserve `is_completed` and `status` |

Mutation responses return immediately.
The extension can read the operation ID and schedule refreshes.
The client does not retry mutations or assume that a completed operation succeeded.

Use Node.js tests with a recording fetch implementation.
Assert request paths, methods, bodies, authorization, pagination, errors, and cancellation.
Use synthetic fixtures, not tenant data.
Add the test command with the tests during implementation.

## Risks / Trade-offs

The reference client is not a formal API specification.
Pin its revision in the proposal and test each request contract against that source.

Resource response types remain broad because the reference lacks complete schemas.
Narrow them later with sanitized evidence from an authorized tenant.

Some tenants need a VPN or a custom certificate authority.
Document standard Node.js certificate configuration and keep certificate validation enabled.

Offline tests cannot prove compatibility with a tenant or a finished side panel.
A later authorized integration test must exercise the actual environment.

## Migration Plan

No existing client behavior needs migration.
Keep the package private during development.
Publish and extension integration remain separate work.
