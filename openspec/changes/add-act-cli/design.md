# Design

## Context

See [the proposal](proposal.md) for the motivation and [the specification](specs/act-cli/spec.md) for the behavior contract.
The package already exports the required lab, topology, operation, and session methods from `src/index.ts`.
Its client accepts an injected fetch implementation, and tests use synthetic responses.
The package requires Node.js 22.12.0 or later.
Commander supplies the CLI behavior, and the client uses native `fetch`.
Its Git ignore rules already exclude `.env` and `.env.*`.

The API reference remains [actrac revision 9992604](https://github.com/Arista-ACT/actrac/tree/9992604a6e65b873e91cbedb84f9fd8298d1b092).
This change consumes the existing client contracts and adds no direct HTTP calls.

## Goals / Non-Goals

The CLI owns terminal behavior and credential loading.
The library owns API validation, requests, pagination, and errors.
Importing the library must not read files, prompt, or start the CLI.

Keep one package and one build.
Use Commander for commands and help, and native Node.js features for environment files and terminal input.
No dotenv dependency is needed.
See the proposal for excluded features.

## Decisions

### Package and executable

Keep the executable wrapper in `src/cli.ts` and the testable command runner in `src/cli-command.ts`.
Map the `act` executable to `dist/cli.js` in `package.json`.
The wrapper also supports installation through an executable symlink without import-path detection.
Import client behavior through `./index.js`, without exporting the CLI from the library entry point.
Add Commander as the sole runtime dependency and Node.js development types for the CLI imports.
Retain the strict TypeScript rules.
Use the existing build, lint, format, and test commands.
Keep the package private rather than introducing publication or a workspace.

During development, invoke the built CLI through `node dist/cli.js`.
The examples below use the installed executable name for readability.

### Commands and flags

Use Commander subcommands, required arguments, and generated help to validate commands before authentication.
Keep ACT-specific validation in the CLI and client rather than introducing a custom command parser.
Global flags are `--help`, `--env-file <path>`, and `--json`.
Accept global flags before or after the command.
Reject flags that belong to another command rather than silently ignoring them.

| Command                    | Additional flags                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| `act labs list`            | `--all`, `--name <name>`, `--state <state>`                                                    |
| `act labs show <id>`       | None                                                                                           |
| `act labs create`          | Required `--name <name>` and `--topology <filename>`, optional `--description <text>`, `--yes` |
| `act labs update <id>`     | At least one of `--name <name>` and `--description <text>`, optional `--yes`                   |
| `act labs delete <id>`     | `--yes`                                                                                        |
| `act labs deploy <id>`     | `--yes`                                                                                        |
| `act labs undeploy <id>`   | `--yes`                                                                                        |
| `act labs start <id>`      | `--yes`                                                                                        |
| `act labs stop <id>`       | `--yes`                                                                                        |
| `act topologies list`      | `--all`, `--name <name>`                                                                       |
| `act topologies show <id>` | None                                                                                           |
| `act operations show <id>` | None                                                                                           |

Resolve state names against `LAB_STATES` without case sensitivity.
Accept names such as `ready` and `deployment_failed`, and preserve the numeric zero for Ready.
Use IDs directly rather than adding name resolution requests.
Pass the topology filename directly to `createLab` as `topology_definition`.

### Environment files

Parse one selected file with `node:util.parseEnv` and read it with `node:fs/promises`.
Resolve `ACT_URL` and `ACT_API_KEY` from `process.env` first, then from that parsed file.
Use file values only when the corresponding environment variable is `undefined`.
An empty environment value is an error rather than permission to choose another credential.
Load only these two values into the client arguments, without copying file entries into `process.env`.
This keeps unrelated file entries from changing process or TLS behavior.

Use `.env` in the current working directory unless `--env-file` selects another path.
An explicit file replaces the default rather than merging multiple files.
Ignore only a missing implicit `.env`.
Report other file failures with a sanitized configuration error.
Resolve help and argument errors before reading a file.
Native parsing handles comments and quotes without shell execution or variable expansion.

Document this template with placeholders:

```dotenv
ACT_URL=https://act.example.test
ACT_API_KEY=replace-with-your-api-key
```

Example invocations after a build:

```sh
node dist/cli.js labs list
node dist/cli.js --env-file .env.lab topologies list --all
node dist/cli.js labs create --name cli-test --topology campus.yaml
node dist/cli.js labs deploy lab-one --yes --json
node dist/cli.js operations show operation-one
```

Never print resolved credentials or environment file contents.
Keep the current Git ignore rules.
Document the template in the README rather than adding a tracked environment file.
Node.js certificate configuration, including `NODE_EXTRA_CA_CERTS`, must exist before Node starts, as the README already explains.

### Ownership and mutation flow

After login, default lab lists use `user: session.user_name` and topology lists use `created_by: session.user_name`.
Without a usable identity, fail a default list rather than removing its filter.
`--all` deliberately omits that owner filter and does not require identity metadata.
This list default is not an authorization boundary for commands that target an explicit resource ID.
ACT remains responsible for authorization.

Resolve arguments and credentials, then request mutation confirmation before login.
Prompt through standard error only when both input and prompt output connect to a terminal.
Name the action and ID, or the creation name and topology.
Accept only an affirmative `y` or `yes` response.
Otherwise decline the action, with no API requests.
`--yes` bypasses the prompt for scripts.

Call the selected public client method once and attempt logout after every successful login.
Keep a successful mutation receipt visible if logout fails, and return status one with a cleanup diagnostic.
Do not retry a mutation, poll an operation, or print a claim that a background action succeeded.

### Output and failures

Select known scalar fields before either text or JSON rendering.
Omit missing fields and fields with unexpected types rather than dumping unknown records.
Keep the same field selection in both formats.

| Record           | Selected fields                                                                     |
| ---------------- | ----------------------------------------------------------------------------------- |
| Lab              | `id`, `name`, `description`, `state`, `user`, `topology_definition`                 |
| Topology         | `id`, `name`, `created_by`, `topology_pathname`, `diagram_pathname`, `device_count` |
| Operation        | `id`, `schema_type`, `status`, `is_completed`                                       |
| Mutation receipt | The selected lab and operation fields that are present                              |

Lab lists select `id`, `name`, and `state`.
Topology lists select `id`, `name`, `topology_pathname`, and `device_count`.
Use the same selected list fields in text and JSON.
Detail commands use the full selections in the table above.
JSON lists contain an array of selected records, and other JSON results contain one selected object or `null`.
For empty text responses, acknowledge that ACT accepted the request without claiming deployment completion.
Escape control characters in server text before terminal rendering.
JSON uses its standard string escaping.

Keep result output on standard output and diagnostics on standard error.
Use exit status zero for successful requests and one for API failures, cleanup failures, or declined actions.
Use exit status two for usage or configuration errors.
Operation show reports the returned status as data, even when that status describes a failed background action.
Use sanitized client error metadata rather than raw response bodies, arbitrary exception messages, or stack traces.

### Offline testing

Use the existing client fetch seam and controlled terminal streams to exercise real client methods without tenant access.
Cover command dispatch, request arguments, owner filters, state zero, empty descriptions, confirmation, logout, and output selection.
Use temporary directories and synthetic environment files for file selection and precedence cases.
Exclude local development environment files and ACT credentials from child-process tests.
Include executable help and failure cases to exercise process exit behavior.
Prove that library imports do not load environment files.

## Risks / Trade-offs

Environment files contain plaintext credentials.
Keep them outside Git, restrict local access, and avoid copying their contents into output or fixtures.

Selected metadata can still contain user-authored sensitive text.
Document the selected fields rather than promising that all output is safe to share.

ACT response records have broad types, so a tenant can omit an expected display field.
Handle missing metadata without printing nested resource objects as a fallback.

An interrupted or failed mutation request can leave the server outcome unknown.
Report the failure without retrying.
Users can inspect the lab before deciding what to do next.

Offline tests establish command and request behavior, not live tenant compatibility or deployment success.
Live mutation tests remain separate from normal development tasks.

## Migration Plan

No existing caller requires migration.
Build the package and use the new executable locally after implementation.
The library export and credential-loading contract remain unchanged.
