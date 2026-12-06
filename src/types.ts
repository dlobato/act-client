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

export interface UpdateTopologyRequest {
  file: ACTRecord;
}

export interface TopologyValidationFailure extends ACTRecord {
  schema_type: "error";
  operation: "validate_topology_definition";
  error: string;
}

export interface ACTValidationIssue {
  readonly loc: readonly (string | number)[];
  readonly msg: string;
  readonly type: string;
}

export type LabAction = "deploy" | "undeploy" | "start" | "stop";
export type LabActionAvailability = { status: "allowed" } | { status: "blocked" | "unknown"; reason: string };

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
export type ACTErrorCode = "http" | "network" | "response" | "timeout" | "aborted" | "session";
