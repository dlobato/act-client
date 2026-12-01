# @dlobato/act-client

This package provides a TypeScript client for the ACT REST API.
The package uses native `fetch` and has no runtime dependencies.
It remains private during development.

Use Node.js 22.12.0 or later.
From this directory, install the dependencies and run all development tasks:

```sh
npm ci
npm run check
```

Tests use synthetic responses and run without an ACT tenant or credentials.
The test suite also compiles the TypeScript examples in this README.

## Connect

Supply the tenant origin and an API key from your application credential store.
The library keeps credentials in memory and does not load `.env` files.
It accepts a hostname or HTTPS origin and adds `/rest/v1`.
It rejects HTTP, embedded credentials, query strings, fragments, and paths below the origin.

```ts
import { ACTClient, type RequestOptions } from "@dlobato/act-client";

export async function connectACT(baseUrl: string, apiKey: string, options: RequestOptions = {}) {
  const client = new ACTClient({ baseUrl, apiKey, timeoutMs: 90_000 });
  const session = await client.connect(options);
  return { client, session };
}
```

Call `await client.disconnect()` when you finish.
Logout clears the local token even when the server rejects the request.
Resource requests require a successful connection.

The connection result contains optional `user_name` and `expiration` fields.
It excludes the bearer token.
The client preserves a numeric `expiration` without conversion or automatic renewal.
Missing or unusable metadata does not invalidate a login with a usable token.

## Labs and topologies

| Method                                            | Purpose                                                                      |
| ------------------------------------------------- | ---------------------------------------------------------------------------- |
| `listLabs(filters, options)`                      | Collect matching labs from the requested offset.                             |
| `getLab(id, options)`                             | Read one lab.                                                                |
| `createLab(input, options)`                       | Create a lab with `name`, `topology_definition`, and optional `description`. |
| `updateLab(id, input, options)`                   | Change the name or description. An empty description clears it.              |
| `deleteLab(id, options)`                          | Delete a lab record.                                                         |
| `deployLab`, `undeployLab`, `startLab`, `stopLab` | Request a lifecycle action with an ID and request parameters.                |
| `listTopologies(filters, options)`                | Collect matching existing topologies from the requested offset.              |
| `getTopology(id, options)`                        | Read one topology.                                                           |
| `getOperation(id, options)`                       | Read one operation without polling.                                          |

Lab filters are `name`, `user`, `topology_definition`, and numeric `state`.
Use the exported `LAB_STATES` constants, including `LAB_STATES.READY` with value zero.
Topology filters are `name`, `created_by`, `topology_pathname`, `diagram_pathname`, and numeric `device_count`.
Numeric filters must be nonnegative safe integers.
Resource IDs must be nonempty strings other than `.` or `..`.
The client encodes each ID as one path segment.

The side panel examples default both lists to the current user.
Use the identity from `connect()` and require it before requesting either list:

```ts
import { ACTClient, type ListOptions, type SessionMetadata } from "@dlobato/act-client";

export async function loadMyResources(client: ACTClient, session: SessionMetadata, options: ListOptions = {}) {
  if (!session.user_name) throw new Error("ACT did not return a user name");
  const [labs, topologies] = await Promise.all([
    client.listLabs({ user: session.user_name }, options),
    client.listTopologies({ created_by: session.user_name }, options),
  ]);
  return { labs, topologies };
}
```

For a tenant-wide topology search, omit `created_by`, for example `client.listTopologies({ name: "campus" })`.
The client adds no owner filter itself.

Resource records use `Record<string, unknown>` and retain unknown fields.
Inspect each field type before you use its value.
Lab lists can contain `devices: null`.
Topology lists can contain `topology: null`.
Use the detail methods when your interface needs the nested fields.
Use `topology_pathname` as the topology definition for a new lab:

```ts
import { ACTClient, type ACTRecord, type RequestOptions } from "@dlobato/act-client";

export async function createSelectedLab(
  client: ACTClient,
  topology: ACTRecord,
  name: string,
  options: RequestOptions = {},
) {
  if (typeof topology.topology_pathname !== "string") {
    throw new Error("The selected topology does not contain a filename");
  }
  return client.createLab({ name, topology_definition: topology.topology_pathname }, options);
}
```

The extension owns confirmations before mutations.
It also owns refresh scheduling after a mutation.
If ACT returns an operation resource, read its status during a later refresh:

```ts
import { ACTClient, type ACTRecord, type RequestOptions } from "@dlobato/act-client";

export async function refreshOperation(
  client: ACTClient,
  receipt: ACTRecord | undefined,
  options: RequestOptions = {},
) {
  if (receipt?.schema_type !== "operation_resource" || typeof receipt.id !== "string") {
    throw new Error("ACT did not return an operation resource");
  }
  return client.getOperation(receipt.id, options);
}
```

Inspect both `is_completed` and `status` in the returned operation.
Completion alone does not establish success.
The extension owns VS Code views and credential storage.
This package imports no VS Code modules.

## Requests and errors

Each asynchronous method accepts request parameters through its final argument.
Use `signal: controller.signal` with an `AbortController` to cancel a request.
Use `timeoutMs` to override the client timeout for one request.
The default timeout is 90,000 milliseconds per request, including response body reads.
Timeouts must be positive finite numbers.

The client rejects redirects and sends each mutation at most once.
It does not retry requests or poll operations.
An empty successful response returns `undefined`.
List methods require a pagination envelope, an object with a `result` array.
They collect matching records from the requested offset onward.
List parameters support `pageSize` and `offset`, with defaults of 200 and zero.
Those values must be safe integers, which JavaScript represents exactly.
The page size must be positive, and the offset must be nonnegative.
The client uses the filtered `total` and ignores `resource_total` when deciding whether to request another page.

Invalid input raises `TypeError` before the request.
Request failures raise `ACTError` with `code`, `method`, and `path`.
An HTTP failure also includes `status`.
The error path is relative to `/rest/v1` and excludes query parameters.

| Code       | Meaning                                                                          |
| ---------- | -------------------------------------------------------------------------------- |
| `http`     | ACT returned an unsuccessful HTTP status, including 404.                         |
| `network`  | The HTTP transport or response body read failed.                                 |
| `response` | ACT returned malformed JSON or an invalid response structure.                    |
| `timeout`  | The request or response body exceeded its timeout.                               |
| `aborted`  | The caller canceled the request.                                                 |
| `session`  | The request requires a connection, or a newer session action replaced the login. |

Generated errors exclude credentials, response bodies, and underlying error causes.
Resource responses can contain nested passwords and other sensitive fields.
Do not log raw responses or copy them into examples and test fixtures.

## Server certificates

Node validates server certificates.
A certificate authority signs server certificates.
If your tenant uses a private certificate authority, set `NODE_EXTRA_CA_CERTS` before Node starts:

```sh
NODE_EXTRA_CA_CERTS=/absolute/path/act-ca.pem node your-app.mjs
```

## Development workflow

`npm ci` installs the development tools and activates the Husky pre-commit hook.
A pre-commit hook runs commands before Git creates a commit.
The hook uses lint-staged to run ESLint fixes and Prettier on staged files.
Staged files are the files selected for a commit.
The hook then runs strict TypeScript analysis across `src/`.
ESLint also detects unhandled Promises and async functions used where synchronous callbacks are required.

Run these commands from the package directory:

| Command                | Purpose                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `npm run check`        | Run lint, format analysis, types, offline tests, build, and strict OpenSpec validation. |
| `npm run lint`         | Analyze TypeScript, JavaScript tests, and tool configuration with ESLint.               |
| `npm run lint:fix`     | Apply available ESLint fixes.                                                           |
| `npm run format`       | Format supported files with Prettier.                                                   |
| `npm run format:check` | Report formatting differences without editing files.                                    |
| `npm run typecheck`    | Analyze source types without generating output.                                         |
| `npm test`             | Build the package and run the offline tests.                                            |
| `npm run build`        | Generate JavaScript and declarations in `dist/`.                                        |
| `npm run spec:check`   | Run strict OpenSpec validation.                                                         |

The formatter excludes generated output, local agent files, credential files, and the dependency lockfile.
Tests use synthetic responses and require no ACT credentials.

GitHub Actions runs `npm ci` and `npm run check` for pull requests to `main` and every push to `main`.
The workflow uses Node.js 22.12.0 and Node.js 24.
It needs no ACT credentials or repository secrets.
Requiring successful results before a merge needs separate GitHub branch protection rules.

OpenSpec records proposed behavior before implementation.
In Codex, use `$openspec-propose` to prepare a change.
Review the proposal, specification, design, and tasks.
Use `$openspec-apply-change` to start implementation after review.
After implementation and validation, use `$openspec-archive-change` to update the current specifications.

Run `npm run spec:check` to inspect the active changes and current specifications.
Run `npx --no-install openspec list` to list the changes.

## ACT API reference

The API reference is [actrac](https://github.com/Arista-ACT/actrac).
The initial proposal targets revision [9992604](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This reference client identifies the REST path as `/rest/v1`.
It exchanges an API key at `/auth/login` for a bearer token.

Authorized read-only exploration at `https://ce.act.arista.com/` informed the active proposal.
That exploration used temporary scripts before this implementation.
It did not test lab mutations or establish complete response schemas.
