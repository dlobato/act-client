# @dlobato/act-client

This package provides a TypeScript client for the ACT REST API.
The client uses native `fetch`.
The command-line interface uses Commander.

See the [changelog](CHANGELOG.md) for release notes.

## Install

Use Node.js 22.12.0 or later.
To use a published npm version, install the library in your application directory:

```sh
npm install @dlobato/act-client --registry=https://registry.npmjs.org/
```

To use GitHub `main` without an npm release, run:

```sh
npm install github:dlobato/act-client#main
```

The Git installation requires Git and enabled npm lifecycle scripts.
npm installs the build tools and runs `prepare` to build the JavaScript and TypeScript declarations.
The `main` branch changes over time. Use a commit hash instead of `main` to select a fixed revision.

The package uses ECMAScript modules and includes TypeScript declarations.
Use `import` from an ECMAScript module, such as a `.mjs` file.
See [Connect](#connect) for a library example.

To install the `act` command globally, run:

```sh
npm install --global @dlobato/act-client --registry=https://registry.npmjs.org/
act --help
act labs create --help
```

The npm package includes compiled files and needs no local build.
Installing a public package requires no npm login.
ACT commands require the tenant credentials described below.

## Command-line interface

The examples below use the globally installed `act` executable.
From an application that installs the package locally, use `npx --no-install act` instead of `act`.

### Credentials and environment files

In the directory where you run the CLI, create a `.env` file with these variables:

```dotenv
ACT_URL=https://act.example.test
ACT_API_KEY=replace-with-your-api-key
```

Replace the placeholders with your tenant origin and API key.
Restrict access to credential files because they contain plaintext secrets.
This repository ignores `.env` and `.env.*`.
Keep credential files out of every repository.

The CLI reads an optional `.env` from its current working directory.
To select another file, use `--env-file`:

```sh
act --env-file .env.lab labs list
```

Relative paths start from the current working directory.
An explicit file replaces `.env`, and a missing explicit file causes a failure.
An absent default `.env` is allowed when the environment supplies both required variables.
An unreadable selected file causes a failure.

Existing environment variables take precedence over file values, independently for `ACT_URL` and `ACT_API_KEY`.
Only unset variables use file values.
The CLI refuses to combine `ACT_API_KEY` from the environment with `ACT_URL` from the default `.env`.
Otherwise, a `.env` in an untrusted directory could send your key to another server.
Set `ACT_URL` in the environment too, or select the file explicitly with `--env-file .env`.
An empty or whitespace-only environment value causes a failure rather than selecting another credential from the file.
Native Node.js parsing supports comments and quoted values without shell execution or variable expansion.
The CLI uses only `ACT_URL` and `ACT_API_KEY` from the file and does not add them to `process.env`.
Set Node.js certificate variables before Node starts, as described under Server certificates.

The CLI accepts no API key argument and saves no session token.
Help works without credentials and does not read an environment file.
The library does not load environment files.

### Commands

| Arguments after `act`                                                    | Purpose                                                                     |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `labs list [--all] [--name <name>] [--state <state>]`                    | List labs. State names include `ready`, `running`, and `deployment_failed`. |
| `labs show <id>`                                                         | Show selected fields for an exact lab ID.                                   |
| `labs devices <id>`                                                      | Show selected hostnames and internal device addresses.                      |
| `labs create --name <name> --topology <filename> [--description <text>]` | Create a lab from an existing topology filename.                            |
| `labs update <id> [--name <name>] [--description <text>]`                | Change a name or description. At least one flag is required.                |
| `labs delete <id>`                                                       | Delete a lab.                                                               |
| `labs deploy <id>`                                                       | Request deployment.                                                         |
| `labs undeploy <id>`                                                     | Request removal of the deployment.                                          |
| `labs start <id>`                                                        | Request that ACT starts a lab.                                              |
| `labs stop <id>`                                                         | Request that ACT stops a lab.                                               |
| `topologies list [--all] [--name <name>]`                                | Find existing topology filenames.                                           |
| `topologies show <id>`                                                   | Show selected topology metadata.                                            |
| `topologies create --name <name> --file <path> [--description <text>]`   | Create a topology from a JSON document file.                                |
| `topologies delete <id>`                                                 | Delete an exact topology after removing its labs.                           |
| `operations show <id>`                                                   | Read operation status once.                                                 |
| `operations wait <id> [--timeout <seconds>] [--interval <seconds>]`      | Wait for successful operation completion.                                   |

Global flags `--help`, `--env-file`, and `--json` work before or after the command.
List commands default to the authenticated user.
If ACT returns no user identity, a default list fails.
Use `--all` to request a tenant-wide list explicitly.
State names ignore case, and `ready` maps to API state zero.
Commands with an ID use that exact ID rather than searching by name.
ACT controls authorization for those resources.

Use the `topology_pathname` from a topology list as the creation filename:

```sh
act topologies list --all
act labs create --name cli-test --topology campus.yaml
act labs update lab-one --description ""
```

The empty description clears the existing description.
Every lab or topology mutation asks for confirmation before login.
The prompt names the action and target, and accepts `y` or `yes` without case sensitivity.
If terminal input or prompt output is unavailable, the action requires `--yes`.

For an authorized script action, use `--yes`:

```sh
act labs deploy lab-one --yes --json
act operations show operation-one --json
```

Mutation commands return the response immediately without polling or automatic retries.
An operation receipt includes its available ID, completion flag, and status.
Use the receipt ID for a later `operations show` command.
A successful exit means that the API request succeeded, not that a background operation succeeded.
Operation show reports a failed operation as data when its status request succeeds.

### Topology files and operation waits

The topology creation command reads a JSON object before login.
To convert an existing YAML topology, use `yq` version 4:

```sh
yq -o=json '.' topology.yml > topology.json
act topologies create --name ci-topology --file topology.json --yes --json
```

Topology files can contain device credentials.
Keep them out of logs, source control, and CI artifacts.
The library accepts a parsed document through `createTopology({ name, file, description })`.
It sends the document as the `file` field in a JSON request.
The library does not read files or parse YAML.

Use the operation ID from a mutation receipt with `operations wait`:

```sh
act operations wait operation-one --timeout 1800 --interval 10 --json
```

The default total wait is 1,800 seconds, with 10 seconds between incomplete responses.
The wait command exits zero only for a completed operation with status `Completed`, without case sensitivity.
Failed completion and timeout return status one.
The command prints one selected final record, with `result_id` when `result.id` contains a resource ID.
Use that ID with `topologies show` to obtain `topology_pathname` for lab creation.
Existing mutation commands still return immediately, and `operations show` still reports status without interpreting success.

`labs devices <id> --json` returns rows with only `hostname` and `internal_ip`.
Unavailable or malformed device data causes a failure.
An empty device collection produces `[]`.
Before using these rows in a hosts file, require safe hostnames, literal IP addresses, and no conflicting mappings.
Device addresses alone do not prove readiness or reachability.

### Output and failures

List commands show tables by default, and detail commands show selected scalar fields.
`--json` writes the same selected fields as one JSON value to standard output.
Empty lists produce `[]`, and successful empty responses produce `null`.
Prompts and errors use standard error.

| Result           | Selected fields                                                                     |
| ---------------- | ----------------------------------------------------------------------------------- |
| Lab list         | `id`, `name`, `state`                                                               |
| Topology list    | `id`, `name`, `topology_pathname`, `device_count`                                   |
| Lab detail       | `id`, `name`, `description`, `state`, `user`, `topology_definition`                 |
| Topology detail  | `id`, `name`, `created_by`, `topology_pathname`, `diagram_pathname`, `device_count` |
| Operation        | `id`, `schema_type`, `status`, `is_completed`                                       |
| Operation wait   | The operation fields and optional scalar `result_id`                                |
| Device addresses | `hostname`, `internal_ip`                                                           |
| Mutation receipt | The resource and operation fields that ACT returns                                  |

The CLI selects known fields and excludes raw nested objects.
Device output requires both address fields, and wait output selects `result_id` from the operation result.
Other output omits missing fields and fields with unexpected types.
It escapes terminal control characters in text output.
Selected fields can still contain sensitive text that a user supplies.
Review output before sharing it.

The CLI attempts logout after every successful login when a command finishes or fails normally.
If the output reader closes early, as `head` can, the command still finishes, logs out, and keeps its normal exit status.
Ctrl-C cancels the active request, wait, or prompt, logs out, and then ends the command. Press it again to end immediately.
An interrupted mutation can still complete in ACT.
If logout fails after a mutation, the receipt remains visible and the command exits with status one.
Inspect the receipt or lab before retrying an action with an unknown outcome.

| Exit status | Meaning                                                                                         |
| ----------- | ----------------------------------------------------------------------------------------------- |
| `0`         | The command succeeds or shows help.                                                             |
| `1`         | An API request fails, logout fails, or the user declines an action.                             |
| `2`         | Arguments, credentials, an environment file, or a required terminal are invalid or unavailable. |

Tests use synthetic credentials and temporary environment files without contacting ACT.
Live lab changes require separate authorization and a disposable lab.

## Connect

Supply the tenant origin and an API key from your application credential store.
The library keeps credentials in memory and does not load `.env` files.
It accepts a hostname or HTTPS origin and adds `/rest/v1`.
It also accepts HTTP for `localhost`, `127.0.0.1`, and `[::1]`, so local mock servers need no certificates.
It rejects HTTP for other hosts, embedded credentials, query strings, fragments, and paths below the origin.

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
| `createTopology(input, options)`                  | Create a topology with `name`, parsed `file`, and optional `description`.    |
| `updateTopology(id, input, options)`              | Update the parsed `file` of an exact topology without changing metadata.     |
| `deleteTopology(id, options)`                     | Delete an exact topology without deleting its labs automatically.            |
| `getOperation(id, options)`                       | Read one operation without polling.                                          |
| `waitForOperation(id, options)`                   | Wait for completion and preserve the final status and result.                |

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

## Topology updates

`updateTopology(id, { file }, options)` sends one `PATCH /rest/v1/topologies/{id}` with the parsed document under `file`.
It preserves unknown document fields and sends no metadata, diagram, or lab changes.
Parse YAML in your application before calling the client.
The method rejects missing, null, array, or nonobject documents before the request.
An object passes only local shape validation. ACT determines whether its contents form a valid topology.

```ts
import { ACTClient, type UpdateTopologyRequest, type RequestOptions } from "@dlobato/act-client";

export function submitTopology(
  client: ACTClient,
  id: string,
  input: UpdateTopologyRequest,
  options: RequestOptions = {},
) {
  return client.updateTopology(id, input, options);
}
```

HTTP acceptance does not prove a successful save.
The method returns the response unchanged without automatic reads, polling, retries, or lab actions.
Preserve the draft until a successful operation and a fresh topology read establish that ACT stored the submitted contents.
Timeout and cancellation can leave an uncertain remote outcome.
Read the exact topology and retained operation before another submission.

The pinned [actrac update method](https://github.com/Arista-ACT/actrac/blob/9992604a6e65b873e91cbedb84f9fd8298d1b092/actrac/api.py#L289-L329) defines the PATCH request.
No supported standalone REST validator appears in that reference or the investigated live OpenAPI document.
The ACT UI Validate button uses private upload and WebSocket calls outside this REST contract.
Do not use PATCH as a validation-only probe. Valid input changes the saved topology.

No proven conditional update mechanism prevents concurrent edits.
A fresh read can detect earlier changes but cannot prevent a write between that read and PATCH.
Live investigation covered a reference from an undeployed Ready lab.
It did not establish update behavior for deployed labs, running labs, or subsequent deployments.
Do not rely on `ref_count` alone to discover references.

### Topology validation failures

Invalid topology contents can return HTTP 200 with a pending operation, then fail during ACT validation.
`getTopologyValidationFailure(operation)` recognizes a completed failed validation operation and returns its original nested result.
Its typed `error` contains ACT's complete multiline message, including reported node names, fields, and invalid values.
It preserves unknown fields such as `error_code` and `schema_version` without conversion.
The nested error code is not the PATCH HTTP status.

The helper returns `undefined` for pending, successful, malformed, or unrelated operations.
Keep the original operation for a generic fallback message.
ACT reports topology issues as text, without a stable structured grammar or YAML line and column positions.
Render messages as text and offer a copy action. Treat them as sensitive data because ACT can echo invalid values.

After the caller submits an update, it can observe the result explicitly:

```ts
import {
  ACTClient,
  getTopologyValidationFailure,
  type ACTRecord,
  type WaitForOperationOptions,
} from "@dlobato/act-client";

export async function observeTopologyUpdate(
  client: ACTClient,
  topologyId: string,
  submitted: ACTRecord,
  receipt: ACTRecord | undefined,
  documentsEqual: (stored: unknown, submitted: ACTRecord) => boolean,
  options: WaitForOperationOptions = {},
) {
  const unknown = { status: "unknown", message: "Refresh the exact topology and retain the draft" } as const;
  if (
    receipt?.schema_type !== "operation_resource" ||
    typeof receipt.id !== "string" ||
    !receipt.id.trim() ||
    receipt.id === "." ||
    receipt.id === ".."
  )
    return unknown;
  const operation = await client.waitForOperation(receipt.id, options);
  if (operation.id !== receipt.id) return unknown;
  const failure = getTopologyValidationFailure(operation);
  if (failure) return { status: "failed", message: failure.error } as const;
  if (typeof operation.status === "string" && operation.status.toLowerCase() === "failed") {
    return { status: "failed", message: "ACT rejected the topology update. Retain the draft" } as const;
  }
  if (
    operation.is_completed !== true ||
    typeof operation.status !== "string" ||
    operation.status.toLowerCase() !== "completed"
  )
    return unknown;
  const saved = await client.getTopology(topologyId, options);
  if (saved?.id !== topologyId || !documentsEqual(saved.topology, submitted)) return unknown;
  return { status: "saved", topology: saved } as const;
}
```

The caller applies its session, target, ownership, and conflict guards before submission.
Keep drafts on thrown request errors, including failures during observation or final retrieval.
Supply a semantic comparison function through `documentsEqual`.
Compare objects without regard to key order. Array order remains significant.

## Lab lifecycle policy

`getLabActionAvailability(state, action)` evaluates an existing record without an HTTP request.
Actions are `deploy`, `undeploy`, `start`, and `stop`, represented by the exported `LabAction` type.
The result contains `status: "allowed"`, `"blocked"`, or `"unknown"`.
Blocked and unknown results include a `reason`.
The query preserves numeric state zero and does not convert strings into numbers.

```ts
import { getLabActionAvailability, type ACTRecord, type LabAction } from "@dlobato/act-client";

export function availableAction(lab: ACTRecord, action: LabAction) {
  return getLabActionAvailability(lab.state, action);
}
```

| State                                        | Deploy  | Undeploy | Start   | Stop    |
| -------------------------------------------- | ------- | -------- | ------- | ------- |
| Ready                                        | Allowed | Unknown  | Blocked | Blocked |
| Deployment Failed                            | Allowed | Unknown  | Blocked | Blocked |
| Stopped                                      | Blocked | Allowed  | Allowed | Blocked |
| Running                                      | Blocked | Allowed  | Blocked | Allowed |
| Known transition                             | Blocked | Blocked  | Blocked | Blocked |
| Other failure, missing, or unsupported state | Unknown | Unknown  | Unknown | Unknown |

Known transitions are Pending, Stopping, Deploying, Undeploying, Rebooting, Starting, and Configuring.
Failure states are Failed, Deployment Failed, and Node Quota Reached.
This table defines application policy, which limits the actions that an application offers.
An allowed result does not guarantee that ACT accepts an action.
ACT remains the final authority, and the lab can change between a read and a write.

Deployment Failed permits a separate explicit Deploy under the policy approved on December 4, 2026.
Before that request, the caller must confirm that the referenced topology exists.
The pure query evaluates only state and cannot establish topology existence or absence of allocated resources.
This rule does not claim that ACT always removes resources after deployment failure.

The pinned [actrac constants](https://github.com/Arista-ACT/actrac/blob/9992604a6e65b873e91cbedb84f9fd8298d1b092/actrac/constants.py#L37-L69) define state numbers.
Its [lifecycle methods](https://github.com/Arista-ACT/actrac/blob/9992604a6e65b873e91cbedb84f9fd8298d1b092/actrac/api.py#L455-L501) define the four POST endpoints.
Neither source defines a complete transition or failure cleanup contract.

The healthy-state controls in [ACTuator revision 9d987f0](https://github.com/dlobato/actuator/tree/9d987f0eec70d31686f88b7796331f5e9ca3112a) inform the Ready, Stopped, and Running rules.
Blocking concurrent transitions and refusing automatic recovery are application safety rules in this change.
They are not upstream server guarantees.

The actrac `OPERATIONS_VALID_STATES` list includes Ready for Undeploy, but it does not define initial-state acceptance or cleanup effects.
It omits failed states.
Undeploy from Ready and failure states remains unsupported by this shared policy and returns `unknown`.
ACTuator currently offers Undeploy for Failed and Deployment Failed.
The reviewed library revision permits explicit Deploy from Deployment Failed, without establishing failed-state cleanup support.
Consumer adoption still requires cleanup evidence or a separate review of its changed failed-state controls.
Offline tests do not establish server support.
See the [evidence record](openspec/changes/archive/2026-12-04-add-lab-lifecycle-policy/evidence.md) for source details and acceptance limits.
The [live follow-up](openspec/changes/archive/2026-12-04-add-lab-lifecycle-policy/live-evidence.md) observed failed Undeploy from Ready and successful Undeploy from Running.
The server reported that Undeploy requires Stopped or Running.
No live test reached numeric failure states, so their cleanup gate remains open.

Direct `deployLab()`, `undeployLab()`, `startLab()`, and `stopLab()` retain their existing behavior.
Each method sends one named mutation and preserves the response without eligibility reads or waits.

### Bring a constrained lab to Running

`ensureLabRunning(id, options)` acts on one exact lab with a captured owner and topology filename.
Both `expectedUser` and `expectedTopologyDefinition` are required nonblank strings.
Every lab observation must match all three values.
Before each mutation, the workflow reads the lab again and uses its latest supported state.
It never searches by name or creates a lab.

From Ready, the workflow deploys once.
From Stopped, it starts once.
From Running, it returns the fresh record unchanged, including unknown fields.
Deployment can reach Running directly, so Start occurs only when a later read reports Stopped.
The workflow waits through known transitions and stale healthy states without repeating an action.
Failure or unsupported states stop the workflow.
This includes Deployment Failed at entry or after accepted work, even though the policy permits a separate explicit Deploy.
It never stops, undeploys, deletes, retries a failed request, or submits cleanup.

```ts
import {
  ACTClient,
  LabLifecycleError,
  type EnsureLabRunningOptions,
  type LabLifecycleUpdate,
} from "@dlobato/act-client";

export async function runSelectedLab(
  client: ACTClient,
  id: string,
  expectedUser: string,
  expectedTopologyDefinition: string,
  onUpdate: (update: LabLifecycleUpdate) => void,
  signal: AbortSignal,
) {
  const options: EnsureLabRunningOptions = {
    expectedUser,
    expectedTopologyDefinition,
    onUpdate,
    signal,
    waitTimeoutMs: 1_800_000,
    pollIntervalMs: 10_000,
    timeoutMs: 90_000,
  };
  try {
    return await client.ensureLabRunning(id, options);
  } catch (error) {
    if (error instanceof LabLifecycleError) {
      // Retain selected context rather than a raw response.
      return {
        code: error.code,
        status: error.status,
        outcome: error.submissionOutcome,
        operationId: error.operationId,
      };
    }
    throw error;
  }
}

export function acceptedSubmission(update: LabLifecycleUpdate) {
  if (!update.submitted) return undefined;
  return { labId: update.labId, action: update.action, receipt: update.receipt };
}
```

One elapsed-time deadline covers every request, operation wait, and delay.
The total default is 1,800,000 milliseconds, with 10,000 milliseconds between incomplete observations.
The client request timeout, normally 90,000 milliseconds, also applies within the remaining total time.
All durations must be positive finite numbers.
Caller cancellation, disconnect, or reconnect stops the workflow and discards late responses.
It never sends a later workflow request with a replacement session.

A response with `schema_type: "operation_resource"` requires a usable ID, boolean `is_completed`, and nonempty `status`.
Every operation observation must match that exact ID.
Only boolean completion with case-insensitive `Completed` permits the next stage.
An empty or direct resource response starts fresh lab observation without inventing an operation ID.
Only a fresh constrained Running record establishes workflow success.

The optional synchronous `onUpdate` callback reports `deploying`, `starting`, `waiting`, and `running` stages.
Updates include `labId`, usable numeric `state`, and `action` when applicable.
After each successful lifecycle POST, one update includes `submitted: true`, the exact `labId`, and its `action`.
This update arrives before operation polling or another lab read, subject to the existing cancellation, deadline, and connection safeguards.
Its `receipt` is optional. HTTP 204 omits it without inventing an operation ID.
Direct resource responses and operation receipts carry the same acceptance marker.
Pre-submission progress, later operation observations, and the final Running update omit `submitted`.
Failed POSTs produce no acceptance update. Deploy followed by Start produces one acceptance update for each action.
Acceptance establishes neither operation success nor observed Running state.
Operation receipts arrive with the marked update, followed by a terminal observation when available.
Receipt fields are limited to usable `schema_type`, `id`, `status`, and `is_completed` values.
Updates exclude raw results, device objects, and topology documents.
Selected text fields can still contain user-supplied sensitive text.
If the callback throws, the workflow stops without replay and excludes that exception from its error.

Workflow failures raise `LabLifecycleError` with `code`, `labId`, `stage`, `operationId`, `submissionOutcome`, and optional readonly `status`.
Codes retain sanitized `ACTError` categories and add `constraint`, `policy`, `operation`, and `observer`.
The error preserves the original `ACTError.status`. Existing constructor calls remain compatible.
The submission outcome is `none` before a write, `accepted` after a successful response, or `unknown` after an uncertain submitted request.
Accepted means that the request returned successfully, not that the lab runs.
Errors exclude raw bodies and causes.
Invalid input raises `TypeError` before any request.

Use `status` to identify authentication failure or HTTP rejection, and use `submissionOutcome` to assess submitted work.
HTTP 401 identifies authentication failure, including an expired session. HTTP 409 identifies a rejected request.
HTTP 503 identifies a server failure. Network failures have no HTTP status.
A failed POST retains `unknown`, including explicit HTTP rejections. The added status does not change that existing outcome.

| Failure                         | `code`    | `status`    | `submissionOutcome` |
| ------------------------------- | --------- | ----------- | ------------------- |
| Initial lab read returns 401    | `http`    | `401`       | `none`              |
| Lifecycle POST returns 401      | `http`    | `401`       | `unknown`           |
| Lifecycle POST returns 409      | `http`    | `409`       | `unknown`           |
| Lifecycle POST returns 503      | `http`    | `503`       | `unknown`           |
| Lifecycle POST loses connection | `network` | `undefined` | `unknown`           |
| Operation poll returns 401      | `http`    | `401`       | `accepted`          |

Cancellation cannot undo accepted ACT work.
After a submitted request stops, inspect the retained receipt and the exact lab before another action.

## Requests and errors

Each asynchronous method accepts request parameters through its final argument.
Use `signal: controller.signal` with an `AbortController` to cancel a request.
Use `timeoutMs` to override the client timeout for one request.
The default timeout is 90,000 milliseconds per request, including response body reads.
Timeouts must be positive finite numbers.

The client rejects redirects and sends each mutation at most once.
It does not retry requests.
Explicit `waitForOperation` and `ensureLabRunning` calls poll operation status.
That method accepts `waitTimeoutMs` for the total wait and `pollIntervalMs` for the delay between incomplete responses.
Their defaults are 1,800,000 and 10,000 milliseconds respectively.
Both values must be positive finite numbers.
The total wait covers requests and delays, and the caller signal can cancel either.
The existing `timeoutMs` still limits each request within the remaining total time.
The method returns completed operations, including failed operations, without interpreting their status:

```ts
import { ACTClient, type WaitForOperationOptions } from "@dlobato/act-client";

export async function waitForACT(client: ACTClient, id: string, options: WaitForOperationOptions = {}) {
  const operation = await client.waitForOperation(id, options);
  return { completed: operation.is_completed, status: operation.status };
}
```

Waits stop on malformed status fields or request failures without retrying.

Direct methods return `undefined` for an empty successful response.
List methods require a pagination envelope, an object with a `result` array.
They collect matching records from the requested offset onward.
List parameters support `pageSize` and `offset`, with defaults of 200 and zero.
Those values must be safe integers, which JavaScript represents exactly.
The page size must be positive, and the offset must be nonnegative.
If a response omits `pageSize`, the next offset advances by the number of returned records.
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

Automatic error output excludes credentials, response contents, and underlying error causes.
Resource responses can contain nested passwords and other sensitive fields.
Do not log raw responses or copy them into examples and test fixtures.

### HTTP validation diagnostics

An HTTP 422 error can expose `error.validationIssues` through an explicit readonly accessor.
Each `ACTValidationIssue` contains only `loc`, `msg`, and `type` from a usable entry in ACT's `detail` array.
`loc` describes a JSON request path with string or numeric segments, such as `["body", "file"]`.
It does not identify a YAML line or column.
These request errors differ from the topology errors returned inside a later operation result.

```ts
import { ACTClient, ACTError, type UpdateTopologyRequest } from "@dlobato/act-client";

export async function submitWithDiagnostics(client: ACTClient, id: string, input: UpdateTopologyRequest) {
  try {
    return { status: "accepted", receipt: await client.updateTopology(id, input) } as const;
  } catch (error) {
    if (error instanceof ACTError && error.validationIssues) {
      return { status: "rejected", issues: error.validationIssues } as const;
    }
    throw error;
  }
}
```

The accessor preserves issue order and full messages without conversion.
It discards `input`, `ctx`, `url`, unknown fields, and malformed entries.
The client accepts diagnostic JSON bodies of at most 65,536 received bytes within the existing request timeout and cancellation limits.
Unsupported content types, malformed JSON, read failures, oversized bodies, and responses without usable issues leave the accessor undefined.
These failures retain the generic HTTP error. Actual timeout and cancellation retain their own error codes.
Other HTTP statuses keep their existing behavior.

Selected messages and location strings can contain sensitive values.
Read them explicitly for user feedback, render them as text, and keep them out of logs and telemetry.
`String(error)`, `error.stack`, JSON serialization, and default inspection exclude diagnostic contents, including after accessor use.
The error retains no raw body or discarded input values.

## Server certificates

Node validates server certificates.
A certificate authority signs server certificates.
If your tenant uses a private certificate authority, set `NODE_EXTRA_CA_CERTS` before Node starts:

```sh
NODE_EXTRA_CA_CERTS=/absolute/path/act-ca.pem node your-app.mjs
```

## Development workflow

The library uses these modules:

| File                         | Responsibility                                                       |
| ---------------------------- | -------------------------------------------------------------------- |
| `src/index.ts`               | Export the public values and types.                                  |
| `src/client.ts`              | Own private sessions and the public resource methods.                |
| `src/types.ts`               | Define public request, response, and lifecycle types.                |
| `src/errors.ts`              | Define the two public error classes.                                 |
| `src/request.ts`             | Send HTTP requests and handle timeouts, cancellation, and responses. |
| `src/http-validation.ts`     | Read bounded validation details from HTTP 422 responses.             |
| `src/pagination.ts`          | Read every matching page and retain filters.                         |
| `src/operation-wait.ts`      | Poll one operation within a total timeout.                           |
| `src/polling.ts`             | Share the wait deadline and polling delay.                           |
| `src/topology-validation.ts` | Recognize failed topology validation operations.                     |
| `src/lab-policy.ts`          | Define lab states and action eligibility.                            |
| `src/lab-lifecycle.ts`       | Bring one constrained lab to Running.                                |
| `src/validation.ts`          | Validate shared values, URLs, resource IDs, and durations.           |
| `src/cli-command.ts`         | Define CLI commands, credentials, and prompts.                       |
| `src/cli-output.ts`          | Select and format the fields that the CLI prints.                    |
| `src/cli.ts`                 | Start the executable and handle Ctrl-C and closed output pipes.      |

Implementation modules import their dependencies directly rather than through `src/index.ts`.
Consumers import the public package root, `@dlobato/act-client`.
The client keeps credentials and session state private.

From a source checkout, install the dependencies and run the development tasks:

```sh
npm ci
npm run check
```

To use the CLI directly from that checkout, build it first:

```sh
npm run build
node dist/cli.js --help
node dist/cli.js labs create --help
```

`npm ci` installs the development tools and runs `prepare` to activate Husky and build the package.
A pre-commit hook runs commands before Git creates a commit.
The hook uses lint-staged to run ESLint fixes and Prettier on staged files.
Staged files are the files selected for a commit.
The hook then runs strict TypeScript analysis across `src/`.
ESLint also detects unhandled Promises and async functions used where synchronous callbacks are required.
It requires type-only imports and prevents implementation modules from importing the public entry.
TypeScript rejects unused declarations, missing returns, and accidental switch fallthrough.
EditorConfig gives supported editors the same whitespace defaults as Prettier.

Run these commands from the package directory:

| Command                | Purpose                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| `npm run check`        | Run lint, complexity, format analysis, types, offline tests, build, and strict OpenSpec validation. |
| `npm run lint`         | Analyze TypeScript, JavaScript tests, and tool configuration with ESLint.                           |
| `npm run lint:fix`     | Apply available ESLint fixes.                                                                       |
| `npm run complexity`   | Fail on any SonarJS, complexity, or size warning in `src/`.                                         |
| `npm run format`       | Format supported files with Prettier.                                                               |
| `npm run format:check` | Report formatting differences without editing files.                                                |
| `npm run typecheck`    | Analyze source types without generating output.                                                     |
| `npm test`             | Build the package and run the offline tests.                                                        |
| `npm run build`        | Generate JavaScript and declarations in `dist/`.                                                    |
| `npm run spec:check`   | Run strict OpenSpec validation.                                                                     |

The formatter excludes generated output, local agent files, credential files, and the dependency lockfile.
Tests use synthetic responses and require no ACT credentials.
The test suite also compiles the TypeScript examples in this README.
Public API tests compile a consumer that imports every public type and calls every client method.
Package tests install an npm archive and a clean Git snapshot in temporary directories.
Both installations exercise the declarations, public runtime exports, and executable, including `updateTopology` and `getTopologyValidationFailure`.
The Git test creates an isolated repository from the current source and build inputs without `dist/` or `node_modules/`.
It also makes sure that internal module imports remain unavailable through the package export map.
Both installations use the npm cache populated by `npm ci` and require no network access.

GitHub Actions runs `npm ci` and then each step of `npm run check` as a named step for pull requests to `main` and every push to `main`.
A test keeps those steps in line with the `check` script.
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

## Publish to npm

The [release workflow](.github/workflows/publish.yml) stages stable GitHub releases on npm.
A staged version is a release candidate that requires approval before public installation.
It skips prereleases and requires a tag of `v<version>` that matches `package.json` and `package-lock.json`.
Its `build` job runs `npm ci`, `npm run check`, and `npm pack` without access to the npm identity.
Its `publish` job receives that identity and only stages the packed file, so development dependencies never run beside it.
Draft releases and tag pushes alone do not stage a package.

### Initial npm setup

Make the GitHub repository public before publication with provenance, which records where the package builds.
Make sure that your npm account can publish under the `@dlobato` scope.
If the package does not exist on npm, publish its first version with the manual commands below.

In the npm package settings, add a GitHub Actions trusted publisher with these values:

| Field                | Value                    |
| -------------------- | ------------------------ |
| Organization or user | `dlobato`                |
| Repository           | `act-client`             |
| Workflow filename    | `publish.yml`            |
| Environment name     | Leave empty.             |
| Allowed actions      | `npm stage publish` only |

Trusted publishing uses short-lived identity tokens instead of a stored npm token.
The workflow needs no `NPM_TOKEN` secret.
Leave the Allow npm publish checkbox unchecked.
Enable two-factor authentication on the npm account that approves releases.
Complete the first automated publication within two days of creating the connection, or recreate the expired connection.
See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) for the external requirements.

### Automated releases

Use the same stable version in `package.json` and `package-lock.json`.
For future patch releases, update both files together without creating a Git tag:

```sh
npm version patch --no-git-tag-version
```

Commit those files and merge the change and publish workflow into `main`.
Create and publish a GitHub release from that commit with the matching tag, such as `v0.3.0`.
Leave the prerelease option disabled.
Inspect the Stage npm release workflow result.
A successful run stages the package and leaves public publication pending approval.
Each release needs a version that npm does not already contain as staged or published.
If a retry reports an existing staged version, inspect that stage before another attempt.
Rerunning an older release uses that release's tagged workflow.
After publication, corrections require a new version.

### Approve a staged release

Use Node.js 24 and the current npm 11 release on your computer.
Sign in with an npm account that has write access to this package.
Run these commands to update npm, authenticate, and list the staged versions:

```sh
npm install --global npm@11
npm login --registry=https://registry.npmjs.org/
npm stage list @dlobato/act-client --registry=https://registry.npmjs.org/
```

Replace `STAGE_ID` below with the identifier for the intended version.
Inspect its version, source commit, and package contents in npm before approval.

```sh
npm stage view STAGE_ID --registry=https://registry.npmjs.org/
```

To publish the staged version publicly, approve it and complete the two-factor authentication prompt:

```sh
npm stage approve STAGE_ID --registry=https://registry.npmjs.org/
```

See [npm staged publishing](https://docs.npmjs.com/cli/v11/commands/npm-stage) for the approval commands.

### Manual first publication

From a clean source checkout, run:

```sh
npm ci
npm run check
npm pack --dry-run
```

The package preview must contain only `LICENSE`, `README.md`, `package.json`, and compiled files under `dist/`.
Keep credentials, environment files, and development files out of the package.
The `prepare` script activates Husky and builds the package before `npm pack` and `npm publish`.
The same script builds Git dependencies before npm installs them.

Authenticate with npm, then publish:

```sh
npm login --registry=https://registry.npmjs.org/
npm publish --access public --registry=https://registry.npmjs.org/
```

The package metadata also selects public access and the public registry.
After either publication method, make sure that the registry reports the expected version:

```sh
npm view @dlobato/act-client version --registry=https://registry.npmjs.org/
```

## License

This project uses the [MIT license](LICENSE).

## ACT API reference

The API reference is [actrac](https://github.com/Arista-ACT/actrac).
The initial proposal targets revision [9992604](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This reference client identifies the REST path as `/rest/v1`.
It exchanges an API key at `/auth/login` for a bearer token.

Authorized read-only exploration against an ACT tenant informed the active proposal.
That exploration used temporary scripts before this implementation.
It did not test lab mutations or establish complete response schemas.
