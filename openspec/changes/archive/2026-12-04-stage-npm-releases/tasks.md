# Tasks

## 1. Staged release

- [x] 1.1 Change the workflow to stage releases and document permissions, review, approval, and retries. Parse the YAML and run the npm 11 staging command in dry-run mode.

## 2. Version and integration

- [x] 2.1 Set package and lockfile versions to `0.1.2` without creating a tag. Run `npm run check`, exercise the version gate, and inspect the archive contents and version.

## Validation results

Validation ran on 2026-12-01 with Node.js 22.14.0, npm 10.9.2, and a temporary npm 11.21.3 installation.

- `HUSKY=0 npm run check` passed lint, formatting, types, all 66 offline tests, the build, and all six OpenSpec changes.
- YAML assertions limited the workflow changes to its name and final command. Triggers, permissions, action revisions, and release checks stayed identical.
- The version gate accepted the actual `v0.1.2` package and passed seven positive and negative probes.
- Parsed package comparisons found only the requested version changes. Dependency versions stayed identical.
- npm 11 ran the staging command with `--dry-run`, public access, provenance, and the public registry. Its preview contained version `0.1.2` and exactly nine expected public files.
- A real npm archive contained the expected version, public metadata, library, declarations, license, README, and CLI executable.
- `git diff --check` passed.

The existing npm 11 warning normalizes the executable path and retains the CLI entry.
No real staging, approval, npm publication, release creation, or account changes ran.
The first authorized release must establish the GitHub identity and npm staging integration.

## Workflow follow-up

- Commit the validated change, push its branch, and open a new PR against `main`.
- Inspect the PR revision and GitHub checks before handing it over.
- Keep this change active for review before archiving.
