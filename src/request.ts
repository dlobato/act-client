import { ACTError } from "./errors.js";
import { readHTTPValidationDetails } from "./http-validation.js";
import type { ACTRecord, RequestOptions } from "./types.js";
import { isRecord, timeoutValue } from "./validation.js";

export async function request(
  baseUrl: string,
  fetch: typeof globalThis.fetch,
  defaultTimeoutMs: number,
  token: string | null | undefined,
  method: string,
  path: string,
  options: RequestOptions,
  body?: ACTRecord,
  query?: URLSearchParams,
): Promise<ACTRecord | undefined> {
  const timeoutMs = timeoutValue(options.timeoutMs === undefined ? defaultTimeoutMs : options.timeoutMs);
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
      const url = new URL(baseUrl + path);
      if (query) url.search = query.toString();
      const response = await fetch(url, {
        method,
        headers,
        redirect: "error",
        signal,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      if (!response.ok) {
        const details = response.status === 422 ? await readHTTPValidationDetails(response, signal) : undefined;
        if (response.status !== 422) void response.body?.cancel().catch(() => {});
        throw new ACTError("http", method, path, response.status, details);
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
