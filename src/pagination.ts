import { ACTError } from "./errors.js";
import type { ACTRecord, ListOptions } from "./types.js";
import { integerAtLeast, isRecord } from "./validation.js";

export async function list(
  path: string,
  filters: ACTRecord,
  options: ListOptions,
  readPage: (query: URLSearchParams) => Promise<ACTRecord | undefined>,
): Promise<ACTRecord[]> {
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
    const page = await readPage(query);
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
