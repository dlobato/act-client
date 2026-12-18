import { setTimeout as delay } from "node:timers/promises";
import type { WaitForOperationOptions } from "./types.js";
import { timeoutValue } from "./validation.js";

// Node timers accept at most 2^31 - 1 milliseconds per interval.
export const MAX_TIMER_MS = 2_147_483_647;

export interface WaitBudget {
  pollIntervalMs: number;
  requestTimeoutMs: number;
  remaining: () => number;
}

/** Validates the wait options and starts the total wait clock. */
export function waitBudget(options: WaitForOperationOptions, defaultTimeoutMs: number): WaitBudget {
  const waitTimeoutMs = timeoutValue(options.waitTimeoutMs === undefined ? 1_800_000 : options.waitTimeoutMs);
  const pollIntervalMs = timeoutValue(options.pollIntervalMs === undefined ? 10_000 : options.pollIntervalMs);
  const requestTimeoutMs = timeoutValue(options.timeoutMs === undefined ? defaultTimeoutMs : options.timeoutMs);
  const started = performance.now();
  return { pollIntervalMs, requestTimeoutMs, remaining: () => waitTimeoutMs - (performance.now() - started) };
}

/** Sleeps one poll interval, never past the total wait, calling `check` before each timer. Rejects if `signal` aborts. */
export async function pausePoll(budget: WaitBudget, signal: AbortSignal | undefined, check: () => void): Promise<void> {
  const nextPoll = performance.now() + budget.pollIntervalMs;
  while (performance.now() < nextPoll) {
    check();
    await delay(
      Math.max(1, Math.min(nextPoll - performance.now(), budget.remaining(), MAX_TIMER_MS)),
      undefined,
      signal ? { signal } : {},
    );
  }
}
