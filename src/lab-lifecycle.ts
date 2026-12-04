import { setTimeout as delay } from "node:timers/promises";
import { ACTError, LabLifecycleError } from "./errors.js";
import { LAB_STATES, getLabActionAvailability, transitionalLabStates } from "./lab-policy.js";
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
import { nonemptyString, resourcePath, timeoutValue } from "./validation.js";

interface LabWorkflowSession {
  connection: AbortController;
  isCurrent: () => boolean;
  request: (method: string, path: string, options: RequestOptions) => Promise<ACTRecord | undefined>;
  register: () => void;
  release: () => void;
}

export async function ensureLabRunning(
  id: string,
  options: EnsureLabRunningOptions,
  defaultTimeoutMs: number,
  createSession: () => LabWorkflowSession,
): Promise<ACTRecord> {
  const path = resourcePath("labs", id);
  const { expectedUser, expectedTopologyDefinition, onUpdate } = options;
  if (!nonemptyString(expectedUser) || !nonemptyString(expectedTopologyDefinition)) {
    throw new TypeError("An expected owner and topology definition are required");
  }
  const waitTimeoutMs = timeoutValue(options.waitTimeoutMs === undefined ? 1_800_000 : options.waitTimeoutMs);
  const pollIntervalMs = timeoutValue(options.pollIntervalMs === undefined ? 10_000 : options.pollIntervalMs);
  const requestTimeoutMs = timeoutValue(options.timeoutMs === undefined ? defaultTimeoutMs : options.timeoutMs);
  const session = createSession();
  const connection = session.connection;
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
    if (!session.isCurrent()) throw fail("session");
    if (signal.aborted) throw fail("aborted");
    if (remaining() <= 0) throw fail("timeout");
  };
  const request = async (method: string, target: string) => {
    guard();
    if (method === "POST") submissionOutcome = "unknown";
    const record = await session.request(method, target, {
      signal,
      timeoutMs: Math.min(requestTimeoutMs, remaining()),
    });
    guard();
    if (method === "POST") submissionOutcome = "accepted";
    return record;
  };
  const readLab = async () => {
    const lab = await request("GET", path);
    if (!lab || lab.id !== id || lab.user !== expectedUser || lab.topology_definition !== expectedTopologyDefinition) {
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
  session.register();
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
    session.release();
    callerSignal?.removeEventListener("abort", cancel);
  }
}
