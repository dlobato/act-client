import { setTimeout as delay } from "node:timers/promises";
import { ACTError } from "./errors.js";
import type { ACTRecord, RequestOptions, WaitForOperationOptions } from "./types.js";
import { nonemptyString, resourcePath, timeoutValue } from "./validation.js";

export async function waitForOperation(
  id: string,
  options: WaitForOperationOptions,
  defaultTimeoutMs: number,
  getOperation: (id: string, options: RequestOptions) => Promise<ACTRecord | undefined>,
): Promise<ACTRecord> {
  const path = resourcePath("operations", id);
  const waitTimeoutMs = timeoutValue(options.waitTimeoutMs === undefined ? 1_800_000 : options.waitTimeoutMs);
  const pollIntervalMs = timeoutValue(options.pollIntervalMs === undefined ? 10_000 : options.pollIntervalMs);
  const requestTimeoutMs = timeoutValue(options.timeoutMs === undefined ? defaultTimeoutMs : options.timeoutMs);
  const started = performance.now();
  const remaining = () => waitTimeoutMs - (performance.now() - started);
  while (true) {
    if (options.signal?.aborted) throw new ACTError("aborted", "GET", path);
    const remainingMs = remaining();
    if (remainingMs <= 0) throw new ACTError("timeout", "GET", path);
    const operation = await getOperation(id, {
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
