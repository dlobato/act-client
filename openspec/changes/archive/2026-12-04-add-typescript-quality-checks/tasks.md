# Tasks

## 1. Local development tools

- [x] 1.1 Add pinned development tools, npm scripts, ESLint and Prettier configuration, and Husky with lint-staged. Document usage, format existing files, and run lint, format, and type analysis. Demonstrate that lint, type, and format failures return nonzero results and that hooks preserve unstaged edits.

## 2. GitHub Actions

- [x] 2.1 Add the workflow for pull requests to `main` and pushes to `main`. Use locked installation and the shared command on Node.js 22.12.0 and 24. Document triggers and inspect workflow syntax, permissions, and action revisions.

## 3. Integration validation

- [x] 3.1 Run a clean dependency installation, the complete shared command, and package inspection. Compare parsed source and test trees with `main` to make sure that formatting preserves behavior. Record results before committing and opening the requested PR.

## Validation results

Validation ran on 2026-12-01 with Node.js 22.14.0 and npm 10.9.2.

| Command or inspection                                                          | Result                                                                                                                                                              |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --engine-strict --cache /tmp/act-client-npm-cache`                     | Passed the locked installation and activated the Husky hook.                                                                                                        |
| `npm run check`                                                                | Passed ESLint, Prettier, strict TypeScript analysis, all 51 offline tests, the build, and both active OpenSpec changes.                                             |
| Temporary negative probes                                                      | ESLint rejected an unhandled Promise, TypeScript rejected an invalid assignment, and Prettier rejected unformatted JSON.                                            |
| Real hooks in an isolated Git repository                                       | A commit with a lint error failed without losing staged content. A valid commit formatted staged content and preserved an unstaged edit.                            |
| Workflow inspection                                                            | YAML parsed without errors. Triggers, Node.js matrix, shared commands, read-only permissions, and action revisions matched the design.                              |
| Parsed syntax comparison against `main`                                        | All nine source and test files retained the same syntax apart from formatting parentheses and parser context flags. Compiler configuration values stayed identical. |
| `npm pack --dry-run --json --ignore-scripts --cache /tmp/act-client-npm-cache` | The preview contained only `README.md`, `package.json`, `dist/index.js`, and `dist/index.d.ts`.                                                                     |
| `git diff --check`                                                             | Passed.                                                                                                                                                             |

No live ACT requests ran.
Repository protection rules remain unchanged.
npm reports two critical audit entries for the existing OpenSpec dependency and its `cross-spawn` dependency.
The advisory concerns command injection on Windows when the dependency starts batch files.
npm also marks the Node.js-compatible ESLint 9 release as unsupported.
See [the design](design.md) for these dependency limits.

## Workflow follow-up

- Open a new PR against `main` and inspect its head revision and GitHub Actions status.
- Keep this change active until implementation review finishes.
