# ACT CLI

## Purpose

Let scripts provision temporary ACT labs, obtain device addresses, and remove their resources around existing network tests.

## ADDED Requirements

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
