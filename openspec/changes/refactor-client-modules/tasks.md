# Tasks

## 1. Public compatibility baseline

- [x] 1.1 Run `npm run check` before implementation and record the current runtime exports and public declarations in this change's evidence.
- [x] 1.2 Add runtime export and strict TypeScript consumer tests before moving code. Make sure that all existing public types, methods, and error constructors remain available.
- [x] 1.3 Add an installed archive test to the Node suite. Make sure that root imports, declarations, the executable, forbidden subpaths, and package contents retain their contracts.

## 2. Shared declarations and policy

- [x] 2.1 Extract `types.ts`, `errors.ts`, `validation.ts`, and `lab-policy.ts` with explicit re-exports from `index.ts`. Make sure that type, session, resource, and policy tests pass.
- [x] 2.2 Preserve single error definitions, state zero, eligibility results, and sanitized fields. Make sure that existing error identity and lifecycle assertions pass.
- [x] 2.3 Add the module map to the README development guide. Make sure that each documented module has one stated responsibility.

## 3. Requests, pagination, and operation waiting

- [x] 3.1 Move HTTP execution into `request.ts` without changing private client state. Make sure that session and cancellation suites retain their request and error assertions.
- [x] 3.2 Extract `pagination.ts` through an internal request callback. Make sure that pagination and resource suites preserve filters, totals, offsets, validation, and request counts.
- [x] 3.3 Extract `operation-wait.ts` through the existing `getOperation` path. Make sure that operation tests retain failed completion, deadlines, cancellation, and immediate first reads.

## 4. Lifecycle orchestration and client entry

- [x] 4.1 Extract `lab-lifecycle.ts` with a captured-session request callback and guard. Make sure that the lifecycle suite preserves identity constraints, progress order, submission outcomes, deadlines, and session replacement.
- [x] 4.2 Move `ACTClient` into `client.ts` and leave explicit public exports in `index.ts`. Make sure that export, consumer, archive, and CLI import-isolation tests pass.
- [x] 4.3 Replace internal CLI imports from `index.ts` with direct imports. Make sure that the complete CLI suite preserves help, output, credentials, authorization, and exit statuses.

## 5. Development rules

- [x] 5.1 Enable the proposed import rules and compiler flags. Make sure that `npm run lint` and `npm run typecheck` pass without broad rule exclusions.
- [x] 5.2 Add `.editorconfig` and document the rules in the README development guide. Make sure that EditorConfig agrees with Prettier and the existing hooks still call the documented commands.

## 6. Integration evidence

- [ ] 6.1 Run `npm run check` on the existing CI Node.js versions. Record terminal results and distinguish local execution from remote CI results.
- [x] 6.2 Compare the final public surface and installed archive with the baseline. Record the result and make sure that no runtime dependency, API contract, credential handling, or release setting changes.

## Workflow follow-up

- Review the completed change before archiving its planning artifacts.
- Keep the pure refactor marker and the current behavior specifications when archiving.
