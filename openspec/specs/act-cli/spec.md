# act-cli Specification

## Purpose

Let users manage ACT labs from a terminal and exercise the client with credentials supplied through environment variables or environment files.

## Requirements

### Requirement: Resource-first commands

The package MUST provide an `act` executable with `labs`, `topologies`, and `operations` command groups.
It MUST support lab list, show, create, update, delete, deploy, undeploy, start, and stop commands.
It MUST support topology list and show commands, and operation show commands.
Show and existing-lab mutation commands MUST accept exact resource IDs.

#### Scenario: Inspect an existing lab

- WHEN the user runs `act labs show lab-one`
- THEN the CLI retrieves that exact lab through the public client API
- AND it does not resolve the argument as a lab name

### Requirement: Help and argument errors

The CLI MUST show help for a bare invocation and support `--help` at each command level without credentials or ACT requests.
Unknown commands, unknown flags, misplaced flags, invalid state names, and missing required arguments MUST fail before ACT requests.
Help MUST describe accepted flags and required arguments.

#### Scenario: Read help without credentials

- WHEN the user runs `act labs create --help` without tenant credentials
- THEN the CLI prints creation usage and exits successfully without reading an environment file or contacting ACT

#### Scenario: Reject an incomplete update

- WHEN the user runs `act labs update lab-one` without a name or description
- THEN the CLI reports a usage error before contacting ACT

### Requirement: Environment file selection

The CLI MUST read an optional `.env` from the current working directory by default.
`--env-file <path>` MUST replace that default with one explicit file.
Relative paths MUST resolve from the current working directory.
A missing default file MUST be allowed.
A missing explicit file or an unreadable selected file MUST fail before ACT requests.

#### Scenario: Select a tenant file

- WHEN the user runs `act --env-file .env.lab labs list`
- THEN the CLI reads `.env.lab` instead of `.env`

#### Scenario: Use environment variables without a file

- WHEN `.env` is absent and both required environment variables contain usable values
- THEN the CLI proceeds without requiring an environment file

#### Scenario: Reject a missing explicit file

- WHEN the user names an environment file that does not exist
- THEN the CLI reports a configuration error without contacting ACT

### Requirement: Credential precedence and isolation

The CLI MUST resolve `ACT_URL` and `ACT_API_KEY` independently from existing environment variables before file values.
Only unset variables MUST fall back to file values, subject to the environment key destination.
Empty or whitespace-only required values MUST fail without printing their contents.
The CLI MUST NOT accept an API key as a command argument or persist credentials or session tokens.
Library imports MUST NOT load environment files.

#### Scenario: Environment overrides the file

- WHEN `ACT_URL` exists in the environment and the selected file supplies both required variables
- THEN the CLI uses the existing URL and the file API key if that key is unset in the environment

#### Scenario: Empty environment value blocks fallback

- WHEN `ACT_API_KEY` is an empty environment variable and the selected file contains a key
- THEN the CLI reports the missing usable key rather than using the file value

#### Scenario: Ignore unrelated file variables

- WHEN the selected file contains variables other than `ACT_URL` and `ACT_API_KEY`
- THEN those variables do not alter the process environment or HTTP transport behavior

### Requirement: Current-user resource lists

Lab and topology lists MUST filter by the authenticated user unless the user supplies `--all`.
The CLI MUST fail a default list if authentication returns no usable user identity.
Both lists MUST support `--name`.
Lab lists MUST support case-insensitive state names through `--state`, including `ready` with API value zero.

#### Scenario: List the current user labs

- WHEN the user runs `act labs list --state ready` and authentication returns user `owner`
- THEN the CLI requests labs with `user=owner` and `state=0`

#### Scenario: List tenant-wide topologies

- WHEN the user runs `act topologies list --all`
- THEN the CLI requests topologies without adding a creator filter

### Requirement: Lab creation and updates

Lab creation MUST require `--name` and `--topology`, with an optional `--description`.
The topology value MUST be an existing topology filename, passed unchanged as the topology definition.
Updates MUST accept `--name`, `--description`, or both.
An explicit empty description MUST clear that description.

#### Scenario: Create from a listed topology filename

- WHEN the user authorizes `act labs create --name cli-test --topology campus.yaml`
- THEN the CLI creates one lab with name `cli-test` and topology definition `campus.yaml`

#### Scenario: Clear a lab description

- WHEN the user authorizes `act labs update lab-one --description ""`
- THEN the CLI updates the description to an empty string without changing the name

### Requirement: Mutation confirmation

All lab mutations MUST require an affirmative terminal confirmation unless the user supplies `--yes`.
The prompt MUST name the action and exact target ID, or the lab name and topology for creation.
Without an interactive terminal or `--yes`, mutations MUST fail before any ACT request.
Declining a prompt MUST send no ACT request and MUST return a nonzero exit status.

#### Scenario: Refuse an unconfirmed script mutation

- WHEN a script runs `act labs delete lab-one` without `--yes`
- THEN the CLI fails without logging in or deleting the lab

#### Scenario: Authorize a script mutation

- WHEN a script runs `act labs stop lab-one --yes`
- THEN the CLI requests that action once without prompting

### Requirement: Selected-field output

List commands MUST show compact tables by default, and other commands MUST show selected scalar fields or an empty-response acknowledgment.
`--json` MUST write one JSON value containing the same selected fields to standard output.
Empty lists MUST produce `[]` in JSON, and empty successful responses MUST produce `null`.
Unknown fields and nested objects MUST be excluded from both output forms.

#### Scenario: Exclude nested topology credentials

- WHEN a topology detail contains a nested password and the user requests `--json`
- THEN the CLI prints selected topology metadata without the topology object or nested password

### Requirement: Asynchronous action receipts

Mutation commands MUST return the selected response fields without polling or retrying the mutation.
An operation receipt MUST retain its available ID, completion flag, and status.
Operation show MUST preserve completion and status without equating completion with success.
A successful command exit MUST mean that its API request succeeded, not that a background operation succeeded.

#### Scenario: Inspect a failed operation

- WHEN ACT returns an operation with `is_completed: true` and `status: "Failed"`
- THEN operation show prints both values unchanged and does not label the operation successful

### Requirement: Failures and session cleanup

The CLI MUST write diagnostics and prompts to standard error and results to standard output.
Exit status MUST be zero for successful commands, one for API failures or declined actions, and two for usage or configuration failures.
After a successful login, the CLI MUST attempt logout when the command finishes or fails normally.
A closed output pipe MUST NOT stop the command, prevent logout, or change its exit status.
Errors MUST exclude credentials, raw response bodies, and stack traces.

#### Scenario: Logout fails after a mutation

- WHEN a mutation returns a receipt and the later logout request fails
- THEN the CLI retains the receipt on standard output and reports the cleanup failure on standard error
- AND it exits with status one without repeating the mutation

#### Scenario: The output reader closes early

- WHEN the reader of standard output closes before the CLI prints an accepted mutation receipt
- THEN the CLI logs out and exits with status zero without a stack trace

### Requirement: Topology mutation commands

The CLI MUST provide `topologies create --name <name> --file <path>` with optional `--description`, and `topologies delete <id>`.
Creation MUST read a JSON object from the selected file before login.
Both commands MUST require terminal authorization or `--yes` and return selected mutation receipts without waiting.

#### Scenario: Create a topology from JSON

- WHEN a script supplies a valid topology file, name, and `--yes`
- THEN the CLI sends one topology creation request through the public client
- AND it prints the selected receipt fields

#### Scenario: Reject an invalid topology file

- WHEN the file is unreadable, invalid JSON, null, or an array
- THEN the CLI exits with status two before login without printing file contents

#### Scenario: Refuse an unauthorized topology mutation

- WHEN a script requests topology deletion without a terminal or `--yes`
- THEN the CLI exits with status two without sending ACT requests

### Requirement: Operation wait command

The CLI MUST provide `operations wait <id>` with `--timeout <seconds>` and `--interval <seconds>`.
Defaults MUST be 1,800 and 10 seconds respectively.
It MUST use the public client wait behavior and print only the final selected record.
It MUST exit zero only when completion is true and status equals `Completed`, without case sensitivity.

#### Scenario: A deployment succeeds

- WHEN ACT returns a pending operation followed by a completed operation with status `Completed`
- THEN the CLI prints one final record and exits zero

#### Scenario: A deployment fails

- WHEN an operation completes with status `Failed`
- THEN the CLI prints its selected final record and exits one

#### Scenario: A wait expires

- WHEN a wait exceeds its total timeout
- THEN the CLI exits one with a sanitized error

#### Scenario: A script supplies invalid wait parameters

- WHEN a script supplies invalid wait durations
- THEN the CLI exits two before login

### Requirement: Created resource ID output

Operation wait output MUST select `id`, `schema_type`, `status`, and `is_completed`.
When the operation result contains a nonempty string `id`, output MUST include that value as scalar `result_id`.
It MUST omit other nested result fields.
Existing `operations show` and mutation output MUST remain unchanged.

#### Scenario: Recover a created topology ID

- WHEN a completed operation result contains a topology ID and nested credentials
- THEN wait output contains the operation ID and `result_id`
- AND it excludes the credentials and the raw result object

### Requirement: Selected device address output

The CLI MUST provide `labs devices <id>` through a lab detail request.
It MUST flatten the device groups into rows that contain only nonempty string fields `hostname` and `internal_ip`.
It MUST report unavailable or malformed device data with status one.
Text and JSON output MUST use the same selected fields and exclude nested credentials.

#### Scenario: Read addresses for an active lab

- WHEN lab details contain device arrays grouped by device type
- THEN the CLI prints each device hostname and internal address once per device entry
- AND JSON output contains an array of the selected rows

#### Scenario: The lab does not yet expose devices

- WHEN lab details contain `devices: null`
- THEN the CLI exits one without inventing an empty device list

### Requirement: Existing CLI contracts

New commands MUST retain credential precedence, HTTPS, selected output, terminal escaping, sanitized errors, and logout behavior.
Read commands MUST NOT request mutation authorization.
Existing commands MUST retain their output fields and exit meanings.
Topology mutations MUST send each action at most once.

#### Scenario: Read device addresses without authorization

- WHEN a script requests device addresses for an exact lab ID
- THEN the CLI performs the read without requiring `--yes` or a terminal

### Requirement: Environment key destination

The CLI MUST NOT combine `ACT_API_KEY` from the environment with `ACT_URL` from the default `.env`.
It MUST fail before ACT requests instead.

#### Scenario: Default file cannot redirect an environment key

- WHEN only `ACT_API_KEY` exists in the environment and the default `.env` supplies `ACT_URL`
- THEN the CLI exits with status two without sending a request or printing either value

#### Scenario: Explicit file supplies the URL for an environment key

- WHEN only `ACT_API_KEY` exists in the environment and the user selects a file with `ACT_URL` through `--env-file`
- THEN the CLI uses the environment key with the file URL

### Requirement: Interrupted commands

The first `SIGINT` MUST cancel the active request, wait, or prompt.
After a successful login, the CLI MUST attempt logout before it ends.
The process MUST then end by `SIGINT`, so a calling shell sees the interruption.
A second `SIGINT` MUST end the process immediately.

#### Scenario: Interrupt an operation wait

- WHEN the user presses Ctrl-C while `act operations wait operation-one` polls
- THEN the CLI stops polling, sends logout, and ends by `SIGINT`

#### Scenario: Interrupt a confirmation prompt

- WHEN the user presses Ctrl-C at a confirmation prompt
- THEN the CLI ends without sending an ACT request
