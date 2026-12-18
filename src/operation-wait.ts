import { ACTError } from "./errors.js";
import { pausePoll, waitBudget } from "./polling.js";
import type { ACTErrorCode, ACTRecord, RequestOptions, WaitForOperationOptions } from "./types.js";
import { nonemptyString, resourcePath } from "./validation.js";

export async function waitForOperation(
  id: string,
  options: WaitForOperationOptions,
  defaultTimeoutMs: number,
  getOperation: (id: string, options: RequestOptions) => Promise<ACTRecord | undefined>,
): Promise<ACTRecord> {
  const path = resourcePath("operations", id);
  const budget = waitBudget(options, defaultTimeoutMs);
  const fail = (code: ACTErrorCode) => new ACTError(code, "GET", path);
  const checkTime = () => {
    if (budget.remaining() <= 0) throw fail("timeout");
  };
  while (true) {
    if (options.signal?.aborted) throw fail("aborted");
    const remainingMs = budget.remaining();
    if (remainingMs <= 0) throw fail("timeout");
    const operation = await getOperation(id, {
      ...options,
      timeoutMs: Math.min(budget.requestTimeoutMs, remainingMs),
    });
    checkTime();
    if (!operation || typeof operation.is_completed !== "boolean" || !nonemptyString(operation.status)) {
      throw fail("response");
    }
    if (operation.is_completed) return operation;
    try {
      await pausePoll(budget, options.signal, checkTime);
    } catch (error) {
      throw error instanceof ACTError ? error : fail("aborted");
    }
  }
}
