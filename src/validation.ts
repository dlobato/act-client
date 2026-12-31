import type { ACTRecord } from "./types.js";

export function nonemptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function isRecord(value: unknown): value is ACTRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function integerAtLeast(value: unknown, minimum: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= minimum;
}

/** Dot segments are refused because URL parsing would resolve them to another path. */
export function isResourceId(value: unknown): value is string {
  return nonemptyString(value) && value !== "." && value !== "..";
}

export function resourcePath(resource: string, id: string): string {
  if (!isResourceId(id)) {
    throw new TypeError("A nonempty resource ID other than a path dot segment is required");
  }
  return `/${resource}/${encodeURIComponent(id)}`;
}

// Plain HTTP stays on this machine, so it is allowed only for local development servers.
const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function tenantUrl(value: string): string {
  const invalid = () =>
    new TypeError(
      "The tenant must be an HTTPS origin, or an HTTP loopback origin, without credentials, a query, or a fragment",
    );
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
  const secure = url.protocol === "https:" || (url.protocol === "http:" && loopbackHosts.has(url.hostname));
  if (!secure || (pathStart !== -1 && candidate.slice(pathStart) !== "/")) {
    throw invalid();
  }
  return `${url.origin}/rest/v1`;
}

export function timeoutValue(value: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new TypeError("The request timeout must be a positive finite number of milliseconds");
  }
  return value;
}
