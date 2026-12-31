# Spec Delta

## MODIFIED Requirements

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
