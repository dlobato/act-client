# Spec Delta

## ADDED Requirements

### Requirement: Environment key destination

The CLI MUST NOT combine `ACT_API_KEY` from the environment with `ACT_URL` from the default `.env`.
It MUST fail before ACT requests instead.

#### Scenario: Default file cannot redirect an environment key

- WHEN only `ACT_API_KEY` exists in the environment and the default `.env` supplies `ACT_URL`
- THEN the CLI exits with status two without sending a request or printing either value

#### Scenario: Explicit file supplies the URL for an environment key

- WHEN only `ACT_API_KEY` exists in the environment and the user selects a file with `ACT_URL` through `--env-file`
- THEN the CLI uses the environment key with the file URL

## MODIFIED Requirements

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
