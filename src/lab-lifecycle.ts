import { ACTError, LabLifecycleError } from "./errors.js";
import { LAB_STATES, getLabActionAvailability, transitionalLabStates } from "./lab-policy.js";
import { pausePoll, waitBudget, type WaitBudget } from "./polling.js";
import type {
  ACTRecord,
  EnsureLabRunningOptions,
  LabAction,
  LabLifecycleStage,
  LabSubmissionOutcome,
  LabLifecycleErrorCode,
  LabOperationReceipt,
  RequestOptions,
} from "./types.js";
import { nonemptyString, resourcePath } from "./validation.js";

interface LabWorkflowSession {
  connection: AbortController;
  isCurrent: () => boolean;
  request: (method: string, path: string, options: RequestOptions) => Promise<ACTRecord | undefined>;
  register: () => void;
  release: () => void;
}

type RecoveryAction = "deploy" | "start";

export async function ensureLabRunning(
  id: string,
  options: EnsureLabRunningOptions,
  defaultTimeoutMs: number,
  createSession: () => LabWorkflowSession,
): Promise<ACTRecord> {
  return new LabWorkflow(id, options, defaultTimeoutMs, createSession).run(options.signal);
}

/** The one action that moves a lab in this state toward Running, if there is one. */
function recoveryAction(state: unknown): RecoveryAction | undefined {
  if (state === LAB_STATES.READY) return "deploy";
  if (state === LAB_STATES.STOPPED) return "start";
  return undefined;
}

function operationIdOf(receipt: ACTRecord): string | undefined {
  const { id } = receipt;
  return nonemptyString(id) && id !== "." && id !== ".." ? id : undefined;
}

function selectReceipt(receipt: ACTRecord): LabOperationReceipt {
  const selected: LabOperationReceipt = {};
  if (nonemptyString(receipt.schema_type)) selected.schema_type = receipt.schema_type;
  if (nonemptyString(receipt.id)) selected.id = receipt.id;
  if (nonemptyString(receipt.status)) selected.status = receipt.status;
  if (typeof receipt.is_completed === "boolean") selected.is_completed = receipt.is_completed;
  return selected;
}

class LabWorkflow {
  readonly #id: string;
  readonly #path: string;
  readonly #expectedUser: string;
  readonly #expectedTopologyDefinition: string;
  readonly #onUpdate: EnsureLabRunningOptions["onUpdate"];
  readonly #budget: WaitBudget;
  readonly #session: LabWorkflowSession;
  readonly #submitted = new Set<LabAction>();
  #stage: LabLifecycleStage = "observing";
  #submissionOutcome: LabSubmissionOutcome = "none";
  #operationId: string | undefined;
  #action: LabAction | undefined;
  #state: number | undefined;

  constructor(
    id: string,
    options: EnsureLabRunningOptions,
    defaultTimeoutMs: number,
    createSession: () => LabWorkflowSession,
  ) {
    this.#path = resourcePath("labs", id);
    const { expectedUser, expectedTopologyDefinition, onUpdate } = options;
    if (!nonemptyString(expectedUser) || !nonemptyString(expectedTopologyDefinition)) {
      throw new TypeError("An expected owner and topology definition are required");
    }
    this.#id = id;
    this.#expectedUser = expectedUser;
    this.#expectedTopologyDefinition = expectedTopologyDefinition;
    this.#onUpdate = onUpdate;
    this.#budget = waitBudget(options, defaultTimeoutMs);
    this.#session = createSession();
  }

  async run(callerSignal: AbortSignal | undefined): Promise<ACTRecord> {
    const connection = this.#session.connection;
    const cancel = () => connection.abort();
    this.#session.register();
    callerSignal?.addEventListener("abort", cancel, { once: true });
    if (callerSignal?.aborted) cancel();
    try {
      return await this.#untilRunning();
    } catch (error) {
      throw this.#lifecycleError(error);
    } finally {
      this.#session.release();
      callerSignal?.removeEventListener("abort", cancel);
    }
  }

  async #untilRunning(): Promise<ACTRecord> {
    this.#guard();
    let lab = await this.#readLab();
    for (;;) {
      this.#guard();
      if (lab.state === LAB_STATES.RUNNING) break;
      lab = await this.#advance(lab);
    }
    this.#stage = "running";
    this.#update();
    return lab;
  }

  /** Submits the next recovery action if it is allowed and untried, otherwise waits for a transition. */
  async #advance(lab: ACTRecord): Promise<ACTRecord> {
    const candidate = recoveryAction(lab.state);
    if (
      candidate &&
      !this.#submitted.has(candidate) &&
      getLabActionAvailability(lab.state, candidate).status === "allowed"
    ) {
      return this.#submit(lab, candidate);
    }
    if (!candidate && !transitionalLabStates.includes(lab.state)) throw this.#fail("policy");
    this.#stage = "waiting";
    this.#update();
    await this.#pause();
    return this.#observe();
  }

  async #submit(lab: ACTRecord, candidate: RecoveryAction): Promise<ACTRecord> {
    this.#stage = candidate === "deploy" ? "deploying" : "starting";
    this.#action = candidate;
    this.#update();
    // Reread right before the POST so a lab that moved on is not sent a stale action.
    const current = await this.#readLab();
    if (current.state !== lab.state) return current;
    this.#operationId = undefined;
    const receipt = await this.#request("POST", `${this.#path}/${candidate}`);
    this.#submitted.add(candidate);
    const recognized = receipt?.schema_type === "operation_resource";
    if (recognized) this.#operationId = operationIdOf(receipt);
    this.#update(receipt, true);
    if (recognized) await this.#followOperation(receipt);
    return this.#observe();
  }

  async #followOperation(receipt: ACTRecord): Promise<void> {
    const operationId = this.#operationId;
    if (!operationId) throw this.#fail("response");
    let operation = receipt;
    let observed = false;
    while (true) {
      if (
        operation.id !== operationId ||
        typeof operation.is_completed !== "boolean" ||
        !nonemptyString(operation.status)
      ) {
        throw this.#fail("response");
      }
      this.#stage = "waiting";
      if (operation.is_completed) {
        this.#update(operation);
        if (operation.status.toLowerCase() !== "completed") throw this.#fail("operation");
        return;
      }
      if (observed) await this.#pause();
      const next = await this.#request("GET", resourcePath("operations", operationId));
      if (!next) throw this.#fail("response");
      operation = next;
      observed = true;
    }
  }

  async #observe(): Promise<ACTRecord> {
    this.#stage = "observing";
    return this.#readLab();
  }

  async #readLab(): Promise<ACTRecord> {
    const lab = await this.#request("GET", this.#path);
    if (
      !lab ||
      lab.id !== this.#id ||
      lab.user !== this.#expectedUser ||
      lab.topology_definition !== this.#expectedTopologyDefinition
    ) {
      throw this.#fail("constraint");
    }
    this.#state = typeof lab.state === "number" && Number.isFinite(lab.state) ? lab.state : undefined;
    return lab;
  }

  async #request(method: "GET" | "POST", target: string): Promise<ACTRecord | undefined> {
    this.#guard();
    if (method === "POST") this.#submissionOutcome = "unknown";
    const record = await this.#session.request(method, target, {
      signal: this.#session.connection.signal,
      timeoutMs: Math.min(this.#budget.requestTimeoutMs, this.#budget.remaining()),
    });
    this.#guard();
    if (method === "POST") this.#submissionOutcome = "accepted";
    return record;
  }

  async #pause(): Promise<void> {
    await pausePoll(this.#budget, this.#session.connection.signal, () => this.#guard());
    this.#guard();
  }

  #update(receipt?: ACTRecord, submission?: true): void {
    // Called through a local so the observer never receives the workflow as `this`.
    const onUpdate = this.#onUpdate;
    try {
      onUpdate?.({
        labId: this.#id,
        stage: this.#stage,
        ...(this.#state === undefined ? {} : { state: this.#state }),
        ...(this.#action === undefined ? {} : { action: this.#action }),
        ...(submission ? { submitted: submission } : {}),
        ...(receipt ? { receipt: selectReceipt(receipt) } : {}),
      });
    } catch {
      throw this.#fail("observer");
    }
    this.#guard();
  }

  #guard(): void {
    if (!this.#session.isCurrent()) throw this.#fail("session");
    if (this.#session.connection.signal.aborted) throw this.#fail("aborted");
    if (this.#budget.remaining() <= 0) throw this.#fail("timeout");
  }

  /** Converts any failure to a lifecycle error, preferring the session, cancellation or deadline reason. */
  #lifecycleError(error: unknown): LabLifecycleError {
    if (error instanceof LabLifecycleError) return error;
    this.#guard();
    return error instanceof ACTError ? this.#fail(error.code, error.status) : this.#fail("aborted");
  }

  #fail(code: LabLifecycleErrorCode, status?: number): LabLifecycleError {
    return new LabLifecycleError(code, this.#id, this.#stage, this.#submissionOutcome, this.#operationId, status);
  }
}
