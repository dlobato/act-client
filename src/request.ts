import { ACTError } from "./errors.js";
import { readHTTPValidationDetails } from "./http-validation.js";
import { MAX_TIMER_MS } from "./polling.js";
import type { ACTRecord, RequestOptions } from "./types.js";
import { isRecord, timeoutValue } from "./validation.js";

/** Settings shared by every request of one client. */
export interface Transport {
  baseUrl: string;
  fetch: typeof globalThis.fetch;
  defaultTimeoutMs: number;
}

/** One ACT request. A null token sends no Authorization header; an undefined one means there is no session. */
export interface ACTCall {
  method: string;
  path: string;
  options: RequestOptions;
  token: string | null | undefined;
  body?: ACTRecord | undefined;
  query?: URLSearchParams | undefined;
}

export async function request(transport: Transport, call: ACTCall): Promise<ACTRecord | undefined> {
  const { baseUrl, fetch, defaultTimeoutMs } = transport;
  const { method, path, options, token, body, query } = call;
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
  let remaining = timeoutMs;
  let timer: ReturnType<typeof setTimeout>;
  const scheduleTimeout = () => {
    const interval = Math.min(remaining, MAX_TIMER_MS);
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
