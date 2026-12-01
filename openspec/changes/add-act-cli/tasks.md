# Tasks

## 1. Executable and command parsing

- [x] 1.1 Add the CLI entry point, Commander, executable mapping, and Node.js development types. Make sure that the existing build succeeds.
- [x] 1.2 Add Commander subcommands and contextual help. Test all command shapes, rejected arguments, and help without credentials or file reads.
- [x] 1.3 Document the local build and executable invocation. Make sure that executable help matches the documented commands.

## 2. Environment files

- [x] 2.1 Add native environment-file parsing for `ACT_URL` and `ACT_API_KEY`. Test optional `.env`, explicit replacement files, relative paths, and unreadable or missing files.
- [x] 2.2 Apply environment precedence only to unset variables. Test mixed sources, empty values, quotes, comments, and isolation from unrelated variables.
- [x] 2.3 Document placeholder values, `--env-file`, precedence, and plaintext credential handling. Make sure that no credential file enters the package or tracked files.
- [x] 2.4 Add isolated tests for library imports and CLI credential failures. Make sure that neither loads developer credentials or prints synthetic secrets.

## 3. Resource commands and output

- [x] 3.1 Connect resource commands to public client methods. Test exact IDs, topology filenames, owner filters, missing identity, state zero, and empty descriptions.
- [x] 3.2 Add mutation prompts and `--yes`. Test affirmative input, refusal, missing terminal input, and no requests before authorization.
- [x] 3.3 Add selected-field text and JSON output. Test empty results, unexpected field types, nested passwords, operation receipts, and escaped terminal control characters.
- [x] 3.4 Add session cleanup, sanitized diagnostics, and exit statuses. Test command failure and logout failure without repeating a mutation or hiding its receipt.
- [x] 3.5 Document the command examples, selected fields, list defaults, confirmations, and operation status behavior. Make sure that examples match command tests.

## 4. Integration

- [x] 4.1 Run the complete development tasks with `npm run check`. Make sure that existing client and README tests still pass.
- [x] 4.2 Inspect `npm pack --dry-run` and the built executable. Make sure that the package includes the executable and library, without environment files.
- [x] 4.3 Review final artifacts against the CLI scenarios. Record any live behavior that remains untested without contacting ACT.

## Validation

`npm run check` passes on Node.js 22.14.0, including all 66 tests and strict OpenSpec validation.
The 15 CLI tests exercise the public client with synthetic responses and temporary environment files.
Executable tests cover help, process exit status, and startup through a symlink.
The package preview contains the built executable, command runner, library, declarations, README, and manifest, without environment files.
No ACT requests ran, and no local credential file was read.
Live tenant compatibility and lab mutations remain untested.

The npm audit reports an existing critical Windows command-injection advisory in the OpenSpec development dependency through `cross-spawn`.
Commander has no reported advisory in this audit.
This change does not modify the affected development dependency.
