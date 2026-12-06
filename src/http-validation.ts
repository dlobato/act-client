import { isRecord } from "./validation.js";

export async function readHTTPValidationDetails(response: Response, signal: AbortSignal): Promise<unknown> {
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  const cancel = () => {
    void reader?.cancel().catch(() => {});
  };
  try {
    const mediaType = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (!/^application\/(?:json|[^\s;/]+\+json)$/iu.test(mediaType) || !response.body) return undefined;
    reader = response.body.getReader();
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) return undefined;
    const bytes = new Uint8Array(65_536);
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > bytes.length - size) return undefined;
      bytes.set(value, size);
      size += value.byteLength;
    }
    const data: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
    return isRecord(data) ? data.detail : undefined;
  } catch {
    return undefined;
  } finally {
    signal.removeEventListener("abort", cancel);
    if (reader) {
      cancel();
      reader.releaseLock();
    } else {
      void response.body?.cancel().catch(() => {});
    }
  }
}
