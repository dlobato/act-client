# Spec Delta

## ADDED Requirements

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
