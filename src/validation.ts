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

export function resourcePath(resource: string, id: string): string {
  if (!nonemptyString(id) || id === "." || id === "..") {
    throw new TypeError("A nonempty resource ID other than a path dot segment is required");
  }
  return `/${resource}/${encodeURIComponent(id)}`;
}

export function tenantUrl(value: string): string {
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

export function timeoutValue(value: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new TypeError("The request timeout must be a positive finite number of milliseconds");
  }
  return value;
}
