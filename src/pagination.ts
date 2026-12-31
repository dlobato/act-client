import { ACTError } from "./errors.js";
import type { ACTRecord, ListOptions } from "./types.js";
import { integerAtLeast, isRecord } from "./validation.js";

interface Page {
  result: ACTRecord[];
  size: number;
  total: number | undefined;
}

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
  const query = filterQuery(filters);
  const records: ACTRecord[] = [];
  while (true) {
    query.set("pageSize", String(pageSize));
    query.set("offset", String(offset));
    const page = checkPage(await readPage(query), pageSize, offset);
    if (!page) throw new ACTError("response", "GET", path);
    records.push(...page.result);
    if (page.result.length === 0 || (page.total !== undefined && offset + page.size >= page.total)) return records;
    const nextOffset = offset + page.size;
    if (!integerAtLeast(nextOffset, 0) || nextOffset <= offset) throw new ACTError("response", "GET", path);
    offset = nextOffset;
    pageSize = page.size;
  }
}

function filterQuery(filters: ACTRecord): URLSearchParams {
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
  return query;
}

/** The page's records, size, and total, or undefined when the page is malformed or not the one requested. */
function checkPage(page: ACTRecord | undefined, pageSize: number, offset: number): Page | undefined {
  if (!page || !Array.isArray(page.result) || !page.result.every(isRecord)) return undefined;
  // Without a reported size, only the returned count shows how far this page reached.
  const size = page.pageSize === undefined ? page.result.length || pageSize : page.pageSize;
  const { total } = page;
  if (
    !integerAtLeast(size, 1) ||
    page.result.length > size ||
    (total !== undefined && !integerAtLeast(total, 0)) ||
    (page.pageOffset !== undefined && page.pageOffset !== offset)
  ) {
    return undefined;
  }
  return { result: page.result, size, total };
}
