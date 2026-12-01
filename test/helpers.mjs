import assert from "node:assert/strict";
import { ACTClient } from "../dist/index.js";

export const apiKey = "synthetic-api-key";
export const token = "synthetic-bearer-token";
export const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export function recordingClient(responses = [], options = {}) {
  const calls = [];
  const client = new ACTClient({
    baseUrl: "https://act.example.test",
    apiKey,
    ...options,
    fetch: async (input, init) => {
      const call = { url: new URL(input), ...init };
      calls.push(call);
      assert.ok(responses.length, "Unexpected HTTP request");
      const next = responses.shift();
      return typeof next === "function" ? next(call) : next;
    },
  });
  return { client, calls };
}

export function expectError(code, status) {
  return (error) => {
    assert.equal(error.name, "ACTError");
    assert.equal(error.code, code);
    if (status !== undefined) assert.equal(error.status, status);
    return true;
  };
}
