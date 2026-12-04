import { setTimeout as delay } from "node:timers/promises";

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

export const LAB_STATES = Object.freeze({
  READY: 0,
  PENDING: 1,
  RUNNING: 2,
  STOPPING: 3,
  STOPPED: 4,
  DEPLOYING: 5,
  UNDEPLOYING: 6,
  REBOOTING: 7,
  STARTING: 8,
  FAILED: 9,
  DEPLOYMENT_FAILED: 10,
  NODE_QUOTA_REACHED: 11,
  CONFIGURING: 12,
} as const);

export type LabAction = "deploy" | "undeploy" | "start" | "stop";
export type LabActionAvailability = { status: "allowed" } | { status: "blocked" | "unknown"; reason: string };

const transitionalLabStates: readonly unknown[] = [
  LAB_STATES.PENDING,
  LAB_STATES.STOPPING,
  LAB_STATES.DEPLOYING,
  LAB_STATES.UNDEPLOYING,
  LAB_STATES.REBOOTING,
  LAB_STATES.STARTING,
  LAB_STATES.CONFIGURING,
];

export function getLabActionAvailability(state: unknown, action: LabAction): LabActionAvailability {
  if (transitionalLabStates.includes(state)) {
    return { status: "blocked", reason: "Wait for the current lab transition to finish." };
  }
  if (state === LAB_STATES.READY) {
    if (action === "deploy") return { status: "allowed" };
    if (action === "undeploy") return { status: "unknown", reason: "Undeploy from Ready lacks cleanup evidence." };
    return { status: "blocked", reason: "Deploy the lab first." };
  }
  if (state === LAB_STATES.DEPLOYMENT_FAILED) {
    if (action === "deploy") return { status: "allowed" };
    if (action === "undeploy")
      return { status: "unknown", reason: "Cleanup after a failed deployment is unsupported." };
    return { status: "blocked", reason: "Deploy the lab again after you confirm that its topology exists." };
  }
  if (state === LAB_STATES.STOPPED) {
    if (action === "start" || action === "undeploy") return { status: "allowed" };
    return { status: "blocked", reason: "The lab is already deployed and stopped." };
  }
  if (state === LAB_STATES.RUNNING) {
    if (action === "stop" || action === "undeploy") return { status: "allowed" };
    return { status: "blocked", reason: "The lab is already deployed and running." };
  }
  return { status: "unknown", reason: "The lab state or its recovery policy is unsupported." };
}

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
export class LabLifecycleError extends Error {
  constructor(
    public readonly code: LabLifecycleErrorCode,
    public readonly labId: string,
    public readonly stage: LabLifecycleStage,
    public readonly submissionOutcome: LabSubmissionOutcome,
    public readonly operationId?: string,
    public readonly status?: number,
  ) {
    super(
      `Lab lifecycle stopped (${code}, ${stage}, submission: ${submissionOutcome}). ACT can still complete submitted work.`,
    );
    this.name = "LabLifecycleError";
  }
}

export type ACTErrorCode = "http" | "network" | "response" | "timeout" | "aborted" | "session";

export class ACTError extends Error {
  constructor(
    public readonly code: ACTErrorCode,
    public readonly method: string,
    public readonly path: string,
    public readonly status?: number,
  ) {
    super(`${method} ${path} failed (${code}${status === undefined ? "" : ` ${status}`})`);
    this.name = "ACTError";
  }
}

function nonemptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isRecord(value: unknown): value is ACTRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integerAtLeast(value: unknown, minimum: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= minimum;
}

function resourcePath(resource: string, id: string): string {
  if (!nonemptyString(id) || id === "." || id === "..") {
    throw new TypeError("A nonempty resource ID other than a path dot segment is required");
  }
  return `/${resource}/${encodeURIComponent(id)}`;
}

function tenantUrl(value: string): string {
  const invalid = () => new TypeError("The tenant must be an HTTPS origin without credentials, a query, or a fragment");
  if (!nonemptyString(value)) throw invalid();
  const input = value.trim();
  if (/[\s\\@?#]/u.test(input)) throw invalid();
  const candidate = input.includes("://") ? input : `https://${input}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw invalid();
  }
  // Inspect the original path because URL normalizes dot segments.
  const pathStart = candidate.indexOf("/", candidate.indexOf("://") + 3);
  if (url.protocol !== "https:" || (pathStart !== -1 && candidate.slice(pathStart) !== "/")) {
    throw invalid();
  }
  return `${url.origin}/rest/v1`;
}

function timeoutValue(value: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new TypeError("The request timeout must be a positive finite number of milliseconds");
  }
  return value;
}

export class ACTClient {
  #baseUrl: string;
  #apiKey: string;
  #fetch: typeof globalThis.fetch;
  #timeoutMs: number;
  #token: string | undefined;
  #sessionVersion = 0;
  #labWorkflows = new Set<AbortController>();

  constructor(options: ACTClientOptions) {
    this.#baseUrl = tenantUrl(options.baseUrl);
    if (!nonemptyString(options.apiKey)) throw new TypeError("An API key is required");
    this.#apiKey = options.apiKey;
    this.#timeoutMs = timeoutValue(options.timeoutMs === undefined ? 90_000 : options.timeoutMs);
    this.#fetch = options.fetch ?? globalThis.fetch;
  }

  async connect(options: RequestOptions = {}): Promise<SessionMetadata> {
    const version = ++this.#sessionVersion;
    for (const workflow of this.#labWorkflows) workflow.abort();
    this.#token = undefined;
    const data = await this.#request("POST", "/auth/login", options, { api_key: this.#apiKey }, undefined, null);
    if (version !== this.#sessionVersion) throw new ACTError("session", "POST", "/auth/login");
    if (!data || !nonemptyString(data.token)) throw new ACTError("response", "POST", "/auth/login");
    this.#token = data.token;
    const session: SessionMetadata = {};
    if (nonemptyString(data.user_name)) session.user_name = data.user_name;
    if (typeof data.expiration === "number" && Number.isFinite(data.expiration)) session.expiration = data.expiration;
    return session;
  }

  async disconnect(options: RequestOptions = {}): Promise<void> {
    const token = this.#token;
    this.#token = undefined;
    ++this.#sessionVersion;
    for (const workflow of this.#labWorkflows) workflow.abort();
    await this.#request("POST", "/auth/logout", options, undefined, undefined, token);
  }

  listLabs(filters: LabFilters = {}, options: ListOptions = {}): Promise<ACTRecord[]> {
    return this.#list(
      "/labs",
      {
        name: filters.name,
        user: filters.user,
        topology_definition: filters.topology_definition,
        state: filters.state,
      },
      options,
    );
  }

  async getLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("GET", resourcePath("labs", id), options);
  }

  async createLab(input: CreateLabRequest, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    if (!nonemptyString(input.name) || !nonemptyString(input.topology_definition)) {
      throw new TypeError("A lab name and topology definition are required");
    }
    const description = input.description === undefined ? "" : input.description;
    if (typeof description !== "string") throw new TypeError("The lab description must be a string");
    return this.#request("POST", "/labs", options, {
      name: input.name,
      description,
      topology_definition: input.topology_definition,
    });
  }

  async updateLab(id: string, input: UpdateLabRequest, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    const path = resourcePath("labs", id);
    const body: ACTRecord = {};
    if (input.name !== undefined) {
      if (!nonemptyString(input.name)) throw new TypeError("The lab name must be a nonempty string");
      body.name = input.name;
    }
    if (input.description !== undefined) {
      if (typeof input.description !== "string") throw new TypeError("The lab description must be a string");
      body.description = input.description;
    }
    if (Object.keys(body).length === 0) throw new TypeError("A lab update requires a name or description");
    return this.#request("PATCH", path, options, body);
  }

  async deleteLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("DELETE", resourcePath("labs", id), options);
  }

  async deployLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("POST", `${resourcePath("labs", id)}/deploy`, options);
  }

  async undeployLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("POST", `${resourcePath("labs", id)}/undeploy`, options);
  }

  async startLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("POST", `${resourcePath("labs", id)}/start`, options);
  }

  async stopLab(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("POST", `${resourcePath("labs", id)}/stop`, options);
  }

  async ensureLabRunning(id: string, options: EnsureLabRunningOptions): Promise<ACTRecord> {
    const path = resourcePath("labs", id);
    const { expectedUser, expectedTopologyDefinition, onUpdate } = options;
    if (!nonemptyString(expectedUser) || !nonemptyString(expectedTopologyDefinition)) {
      throw new TypeError("An expected owner and topology definition are required");
    }
    const waitTimeoutMs = timeoutValue(options.waitTimeoutMs === undefined ? 1_800_000 : options.waitTimeoutMs);
    const pollIntervalMs = timeoutValue(options.pollIntervalMs === undefined ? 10_000 : options.pollIntervalMs);
    const requestTimeoutMs = timeoutValue(options.timeoutMs === undefined ? this.#timeoutMs : options.timeoutMs);
    const version = this.#sessionVersion;
    const token = this.#token;
    const connection = new AbortController();
    const signal = connection.signal;
    const callerSignal = options.signal;
    const cancel = () => connection.abort();
    const started = performance.now();
    const remaining = () => waitTimeoutMs - (performance.now() - started);
    let stage: LabLifecycleStage = "observing";
    let submissionOutcome: LabSubmissionOutcome = "none";
    let operationId: string | undefined;
    let action: LabAction | undefined;
    let state: number | undefined;
    const submitted = new Set<LabAction>();
    const fail = (code: LabLifecycleErrorCode, status?: number) =>
      new LabLifecycleError(code, id, stage, submissionOutcome, operationId, status);
    const guard = () => {
      if (version !== this.#sessionVersion || token === undefined) throw fail("session");
      if (signal.aborted) throw fail("aborted");
      if (remaining() <= 0) throw fail("timeout");
    };
    const request = async (method: string, target: string) => {
      guard();
      if (method === "POST") submissionOutcome = "unknown";
      const record = await this.#request(
        method,
        target,
        {
          signal,
          timeoutMs: Math.min(requestTimeoutMs, remaining()),
        },
        undefined,
        undefined,
        token,
      );
      guard();
      if (method === "POST") submissionOutcome = "accepted";
      return record;
    };
    const readLab = async () => {
      const lab = await request("GET", path);
      if (
        !lab ||
        lab.id !== id ||
        lab.user !== expectedUser ||
        lab.topology_definition !== expectedTopologyDefinition
      ) {
        throw fail("constraint");
      }
      state = typeof lab.state === "number" && Number.isFinite(lab.state) ? lab.state : undefined;
      return lab;
    };
    const update = (receipt?: ACTRecord, submission?: true) => {
      const selected: LabOperationReceipt = {};
      if (receipt) {
        if (nonemptyString(receipt.schema_type)) selected.schema_type = receipt.schema_type;
        if (nonemptyString(receipt.id)) selected.id = receipt.id;
        if (nonemptyString(receipt.status)) selected.status = receipt.status;
        if (typeof receipt.is_completed === "boolean") selected.is_completed = receipt.is_completed;
      }
      try {
        onUpdate?.({
          labId: id,
          stage,
          ...(state === undefined ? {} : { state }),
          ...(action === undefined ? {} : { action }),
          ...(submission ? { submitted: submission } : {}),
          ...(receipt ? { receipt: selected } : {}),
        });
      } catch {
        throw fail("observer");
      }
      guard();
    };
    const pause = async () => {
      const nextPoll = performance.now() + pollIntervalMs;
      while (performance.now() < nextPoll) {
        guard();
        await delay(Math.max(1, Math.min(nextPoll - performance.now(), remaining(), 2_147_483_647)), undefined, {
          signal,
        });
      }
      guard();
    };
    this.#labWorkflows.add(connection);
    callerSignal?.addEventListener("abort", cancel, { once: true });
    if (callerSignal?.aborted) cancel();
    try {
      guard();
      let lab = await readLab();
      while (true) {
        guard();
        if (lab.state === LAB_STATES.RUNNING) {
          stage = "running";
          update();
          return lab;
        }
        const candidate =
          lab.state === LAB_STATES.READY ? "deploy" : lab.state === LAB_STATES.STOPPED ? "start" : undefined;
        if (
          candidate &&
          !submitted.has(candidate) &&
          getLabActionAvailability(lab.state, candidate).status === "allowed"
        ) {
          stage = candidate === "deploy" ? "deploying" : "starting";
          action = candidate;
          update();
          const previousState = lab.state;
          lab = await readLab();
          if (lab.state !== previousState) continue;
          operationId = undefined;
          const receipt = await request("POST", `${path}/${candidate}`);
          submitted.add(candidate);
          const recognized = receipt?.schema_type === "operation_resource";
          if (recognized && nonemptyString(receipt.id) && receipt.id !== "." && receipt.id !== "..")
            operationId = receipt.id;
          update(receipt, true);
          if (recognized) {
            if (!operationId) throw fail("response");
            let operation = receipt;
            let observed = false;
            while (true) {
              if (
                operation.id !== operationId ||
                typeof operation.is_completed !== "boolean" ||
                !nonemptyString(operation.status)
              ) {
                throw fail("response");
              }
              if (operation.is_completed) {
                stage = "waiting";
                update(operation);
                if (operation.status.toLowerCase() !== "completed") throw fail("operation");
                break;
              }
              stage = "waiting";
              if (observed) await pause();
              const next = await request("GET", resourcePath("operations", operationId));
              if (!next) throw fail("response");
              operation = next;
              observed = true;
            }
          }
          stage = "observing";
          lab = await readLab();
          continue;
        }
        if (!candidate && !transitionalLabStates.includes(lab.state)) throw fail("policy");
        stage = "waiting";
        update();
        await pause();
        stage = "observing";
        lab = await readLab();
      }
    } catch (error) {
      if (error instanceof LabLifecycleError) throw error;
      guard();
      if (error instanceof ACTError) throw fail(error.code, error.status);
      throw fail("aborted");
    } finally {
      this.#labWorkflows.delete(connection);
      callerSignal?.removeEventListener("abort", cancel);
    }
  }

  listTopologies(filters: TopologyFilters = {}, options: ListOptions = {}): Promise<ACTRecord[]> {
    return this.#list(
      "/topologies",
      {
        name: filters.name,
        created_by: filters.created_by,
        topology_pathname: filters.topology_pathname,
        diagram_pathname: filters.diagram_pathname,
        device_count: filters.device_count,
      },
      options,
    );
  }

  async getTopology(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("GET", resourcePath("topologies", id), options);
  }

  async createTopology(input: CreateTopologyRequest, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    if (!nonemptyString(input.name) || !isRecord(input.file)) {
      throw new TypeError("A topology name and document object are required");
    }
    const description = input.description === undefined ? "" : input.description;
    if (typeof description !== "string") throw new TypeError("The topology description must be a string");
    return this.#request("POST", "/topologies", options, { name: input.name, description, file: input.file });
  }

  async deleteTopology(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("DELETE", resourcePath("topologies", id), options);
  }

  async getOperation(id: string, options: RequestOptions = {}): Promise<ACTRecord | undefined> {
    return this.#request("GET", resourcePath("operations", id), options);
  }

  async waitForOperation(id: string, options: WaitForOperationOptions = {}): Promise<ACTRecord> {
    const path = resourcePath("operations", id);
    const waitTimeoutMs = timeoutValue(options.waitTimeoutMs === undefined ? 1_800_000 : options.waitTimeoutMs);
    const pollIntervalMs = timeoutValue(options.pollIntervalMs === undefined ? 10_000 : options.pollIntervalMs);
    const requestTimeoutMs = timeoutValue(options.timeoutMs === undefined ? this.#timeoutMs : options.timeoutMs);
    const started = performance.now();
    const remaining = () => waitTimeoutMs - (performance.now() - started);
    while (true) {
      if (options.signal?.aborted) throw new ACTError("aborted", "GET", path);
      const remainingMs = remaining();
      if (remainingMs <= 0) throw new ACTError("timeout", "GET", path);
      const operation = await this.getOperation(id, {
        ...options,
        timeoutMs: Math.min(requestTimeoutMs, remainingMs),
      });
      if (remaining() <= 0) throw new ACTError("timeout", "GET", path);
      if (!operation || typeof operation.is_completed !== "boolean" || !nonemptyString(operation.status)) {
        throw new ACTError("response", "GET", path);
      }
      if (operation.is_completed) return operation;
      const nextPoll = performance.now() + pollIntervalMs;
      while (performance.now() < nextPoll) {
        if (remaining() <= 0) throw new ACTError("timeout", "GET", path);
        try {
          await delay(Math.max(1, Math.min(nextPoll - performance.now(), remaining(), 2_147_483_647)), undefined, {
            ...(options.signal ? { signal: options.signal } : {}),
          });
        } catch {
          throw new ACTError("aborted", "GET", path);
        }
      }
    }
  }

  async #list(path: string, filters: ACTRecord, options: ListOptions): Promise<ACTRecord[]> {
    let pageSize = options.pageSize === undefined ? 200 : options.pageSize;
    let offset = options.offset === undefined ? 0 : options.offset;
    if (!integerAtLeast(pageSize, 1) || !integerAtLeast(offset, 0)) {
      throw new TypeError("The page size must be a positive safe integer and the offset a nonnegative safe integer");
    }
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value === undefined) continue;
      if (key === "state" || key === "device_count") {
        if (!integerAtLeast(value, 0)) throw new TypeError("Numeric filters must be nonnegative safe integers");
      } else if (typeof value !== "string") {
        throw new TypeError("Text filters must be strings");
      }
      query.set(key, String(value));
    }
    const records: ACTRecord[] = [];
    while (true) {
      query.set("pageSize", String(pageSize));
      query.set("offset", String(offset));
      const page = await this.#request("GET", path, options, undefined, query);
      const size = page?.pageSize === undefined ? pageSize : page.pageSize;
      const total = page?.total;
      if (
        !page ||
        !Array.isArray(page.result) ||
        !page.result.every(isRecord) ||
        !integerAtLeast(size, 1) ||
        page.result.length > size ||
        (total !== undefined && !integerAtLeast(total, 0)) ||
        (page.pageOffset !== undefined && page.pageOffset !== offset)
      ) {
        throw new ACTError("response", "GET", path);
      }
      records.push(...page.result);
      if (page.result.length === 0 || (total !== undefined && offset + size >= total)) return records;
      const nextOffset = offset + size;
      if (!integerAtLeast(nextOffset, 0) || nextOffset <= offset) throw new ACTError("response", "GET", path);
      offset = nextOffset;
      pageSize = size;
    }
  }

  async #request(
    method: string,
    path: string,
    options: RequestOptions,
    body?: ACTRecord,
    query?: URLSearchParams,
    token: string | null | undefined = this.#token,
  ): Promise<ACTRecord | undefined> {
    const timeoutMs = timeoutValue(options.timeoutMs === undefined ? this.#timeoutMs : options.timeoutMs);
    if (token === undefined) throw new ACTError("session", method, path);
    const timeout = new AbortController();
    const timeoutReason = Symbol("timeout");
    const signal = AbortSignal.any(options.signal ? [options.signal, timeout.signal] : [timeout.signal]);
    const abortError = () => new ACTError(signal.reason === timeoutReason ? "timeout" : "aborted", method, path);
    if (signal.aborted) throw abortError();
    let onAbort!: () => void;
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => reject(abortError());
      signal.addEventListener("abort", onAbort, { once: true });
    });
    // Node timers accept at most 2^31 - 1 milliseconds per interval.
    let remaining = timeoutMs;
    let timer: ReturnType<typeof setTimeout>;
    const scheduleTimeout = () => {
      const interval = Math.min(remaining, 2_147_483_647);
      timer = setTimeout(() => {
        remaining -= interval;
        if (remaining > 0) scheduleTimeout();
        else timeout.abort(timeoutReason);
      }, interval);
    };
    scheduleTimeout();
    try {
      const pending = (async () => {
        const headers: Record<string, string> = { Accept: "application/json" };
        if (token !== null) headers.Authorization = `Bearer ${token}`;
        if (body !== undefined) headers["Content-Type"] = "application/json";
        const url = new URL(this.#baseUrl + path);
        if (query) url.search = query.toString();
        const response = await this.#fetch(url, {
          method,
          headers,
          redirect: "error",
          signal,
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        if (!response.ok) {
          void response.body?.cancel().catch(() => {});
          throw new ACTError("http", method, path, response.status);
        }
        const text = await response.text();
        if (text.length === 0) return undefined;
        let data: unknown;
        try {
          data = JSON.parse(text);
        } catch {
          throw new ACTError("response", method, path);
        }
        if (!isRecord(data)) throw new ACTError("response", method, path);
        return data;
      })();
      return await Promise.race([pending, aborted]);
    } catch (error) {
      if (signal.aborted) throw abortError();
      if (error instanceof ACTError) throw error;
      throw new ACTError("network", method, path);
    } finally {
      clearTimeout(timer!);
      signal.removeEventListener("abort", onAbort);
    }
  }
}
