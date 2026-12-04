# Refactor Evidence

## Baseline

The starting main commit is `709e290945170cb72555b2936556a0b8e742a7f3`.
Its tracked tree matches the proposal baseline `8e457813c1bff07545c0d3c09ec02c25367dd214`.
Before implementation, `npm run check` passed on Node.js 24.23.0 with 106 tests and seven OpenSpec items.
The run used normal child-process access because the sandbox prevents the existing CLI suite from completing.

The runtime exports are `ACTClient`, `ACTError`, `LAB_STATES`, `LabLifecycleError`, and `getLabActionAvailability`.
The complete baseline public declarations follow for comparison after extraction.

```ts
export type ACTRecord = Record<string, unknown>;
export interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}
export interface WaitForOperationOptions extends RequestOptions {
  waitTimeoutMs?: number;
  pollIntervalMs?: number;
}
export interface ACTClientOptions {
  baseUrl: string;
  apiKey: string;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}
export interface SessionMetadata {
  user_name?: string;
  expiration?: number;
}
export interface ListOptions extends RequestOptions {
  pageSize?: number;
  offset?: number;
}
export interface LabFilters {
  name?: string;
  user?: string;
  topology_definition?: string;
  state?: number;
}
export interface TopologyFilters {
  name?: string;
  created_by?: string;
  topology_pathname?: string;
  diagram_pathname?: string;
  device_count?: number;
}
export interface CreateLabRequest {
  name: string;
  topology_definition: string;
  description?: string;
}
export interface UpdateLabRequest {
  name?: string;
  description?: string;
}
export interface CreateTopologyRequest {
  name: string;
  file: ACTRecord;
  description?: string;
}
export declare const LAB_STATES: Readonly<{
  readonly READY: 0;
  readonly PENDING: 1;
  readonly RUNNING: 2;
  readonly STOPPING: 3;
  readonly STOPPED: 4;
  readonly DEPLOYING: 5;
  readonly UNDEPLOYING: 6;
  readonly REBOOTING: 7;
  readonly STARTING: 8;
  readonly FAILED: 9;
  readonly DEPLOYMENT_FAILED: 10;
  readonly NODE_QUOTA_REACHED: 11;
  readonly CONFIGURING: 12;
}>;
export type LabAction = "deploy" | "undeploy" | "start" | "stop";
export type LabActionAvailability =
  | {
      status: "allowed";
    }
  | {
      status: "blocked" | "unknown";
      reason: string;
    };
export declare function getLabActionAvailability(state: unknown, action: LabAction): LabActionAvailability;
export type LabLifecycleStage = "observing" | "deploying" | "starting" | "waiting" | "running";
export type LabSubmissionOutcome = "none" | "accepted" | "unknown";
export interface LabOperationReceipt {
  schema_type?: string;
  id?: string;
  status?: string;
  is_completed?: boolean;
}
export interface LabLifecycleUpdate {
  labId: string;
  stage: LabLifecycleStage;
  state?: number;
  action?: LabAction;
  submitted?: true;
  receipt?: LabOperationReceipt;
}
export interface EnsureLabRunningOptions extends WaitForOperationOptions {
  expectedUser: string;
  expectedTopologyDefinition: string;
  onUpdate?: (update: LabLifecycleUpdate) => void;
}
export type LabLifecycleErrorCode = ACTErrorCode | "constraint" | "policy" | "operation" | "observer";
export declare class LabLifecycleError extends Error {
  readonly code: LabLifecycleErrorCode;
  readonly labId: string;
  readonly stage: LabLifecycleStage;
  readonly submissionOutcome: LabSubmissionOutcome;
  readonly operationId?: string | undefined;
  readonly status?: number | undefined;
  constructor(
    code: LabLifecycleErrorCode,
    labId: string,
    stage: LabLifecycleStage,
    submissionOutcome: LabSubmissionOutcome,
    operationId?: string | undefined,
    status?: number | undefined,
  );
}
export type ACTErrorCode = "http" | "network" | "response" | "timeout" | "aborted" | "session";
export declare class ACTError extends Error {
  readonly code: ACTErrorCode;
  readonly method: string;
  readonly path: string;
  readonly status?: number | undefined;
  constructor(code: ACTErrorCode, method: string, path: string, status?: number | undefined);
}
export declare class ACTClient {
  #private;
  constructor(options: ACTClientOptions);
  connect(options?: RequestOptions): Promise<SessionMetadata>;
  disconnect(options?: RequestOptions): Promise<void>;
  listLabs(filters?: LabFilters, options?: ListOptions): Promise<ACTRecord[]>;
  getLab(id: string, options?: RequestOptions): Promise<ACTRecord | undefined>;
  createLab(input: CreateLabRequest, options?: RequestOptions): Promise<ACTRecord | undefined>;
  updateLab(id: string, input: UpdateLabRequest, options?: RequestOptions): Promise<ACTRecord | undefined>;
  deleteLab(id: string, options?: RequestOptions): Promise<ACTRecord | undefined>;
  deployLab(id: string, options?: RequestOptions): Promise<ACTRecord | undefined>;
  undeployLab(id: string, options?: RequestOptions): Promise<ACTRecord | undefined>;
  startLab(id: string, options?: RequestOptions): Promise<ACTRecord | undefined>;
  stopLab(id: string, options?: RequestOptions): Promise<ACTRecord | undefined>;
  ensureLabRunning(id: string, options: EnsureLabRunningOptions): Promise<ACTRecord>;
  listTopologies(filters?: TopologyFilters, options?: ListOptions): Promise<ACTRecord[]>;
  getTopology(id: string, options?: RequestOptions): Promise<ACTRecord | undefined>;
  createTopology(input: CreateTopologyRequest, options?: RequestOptions): Promise<ACTRecord | undefined>;
  deleteTopology(id: string, options?: RequestOptions): Promise<ACTRecord | undefined>;
  getOperation(id: string, options?: RequestOptions): Promise<ACTRecord | undefined>;
  waitForOperation(id: string, options?: WaitForOperationOptions): Promise<ACTRecord>;
}
```

## Implementation validation

`src/index.ts` now contains 25 lines of explicit public exports.
`src/client.ts` contains 211 lines, and `src/lab-lifecycle.ts` contains 188 lines.
The other extracted library modules contain 29 to 88 lines each.

On Node.js 24.23.0, `npm run check` passed with 109 tests and seven OpenSpec items.
The three added tests passed against the baseline before extraction and the completed refactor afterward.
The archive test installs only production dependencies from the npm cache and compiles the same strict consumer outside the checkout.
It also exercises the installed executable and rejects internal package subpaths.

A TypeScript compiler comparison resolved every re-export to its declaration and printed the normalized syntax.
All 25 exported declarations matched the baseline exactly, including every public class signature and type.
The existing tests retain coverage for error identity, filtered pagination, state zero, request counts, cancellation, deadlines, and session replacement.

A final source review traced session capture, workflow registration, cancellation, and cleanup across the new module boundaries.
The client retains private credentials and controllers.
Request callbacks preserve the injected fetch receiver and captured lifecycle token.
Direct mutations still send one request, and the explicit operation wait retains its original completion rules.

`package.json`, `package-lock.json`, `.github/`, and `openspec/specs/` have no changes from the baseline.
The refactor adds no dependency, API behavior, release change, or live ACT test.

## npm 10 archive compatibility

The first CI run passed on Node.js 24 but exposed an npm 10 difference on Node.js 22.12.0.
Despite `--ignore-scripts`, npm 10 runs the `prepare` hook and places its output before the archive JSON.
The archive test now reads the JSON array after that output.
A local Node.js 22.14.0 trial with npm 10 and `HUSKY=0` reproduced the hook output and passed after the fix.

## Remote CI

[Checks run 47332537823](https://github.com/dlobato/act-client/actions/runs/47332537823) passed at commit `232fa1cbaf990ca66db0d08c6b5824791b5a9b1c`.
Both jobs ran `npm ci` and `npm run check` successfully.
The matrix covered Node.js 22.12.0 and 24 with 109 tests and seven OpenSpec items per job.
The remaining completion commit updates only this evidence and the task status.

[PR 11](https://github.com/dlobato/act-client/pull/11) remains open for review.
The implementation completes all 16 tracked tasks and leaves the OpenSpec change active.
No live ACT testing or archive operation forms part of this delivery.
