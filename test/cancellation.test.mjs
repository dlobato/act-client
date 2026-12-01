import assert from "node:assert/strict";
import test from "node:test";
import { apiKey, token, json, recordingClient, expectError } from "./helpers.mjs";

test("a pre-aborted signal prevents the HTTP request and hides its reason", async () => {
  const controller = new AbortController();
  controller.abort(new Error(apiKey));
  const { client, calls } = recordingClient([]);
  await assert.rejects(client.connect({ signal: controller.signal }), (error) => {
    assert.equal(error.code, "aborted");
    assert.ok(!String(error).includes(apiKey));
    assert.equal(error.cause, undefined);
    return true;
  });
  assert.equal(calls.length, 0);
});

test("caller cancellation bounds even a fetch that ignores its signal", async () => {
  const controller = new AbortController();
  const { client, calls } = recordingClient([() => new Promise(() => {})]);
  const pending = client.connect({ signal: controller.signal });
  const rejected = assert.rejects(pending, expectError("aborted"));
  controller.abort();
  await rejected;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].signal.aborted, true);
});

test("the default timeout is 90 seconds and does not retry", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { client, calls } = recordingClient([() => new Promise(() => {})]);
  const rejected = assert.rejects(client.connect(), expectError("timeout"));
  context.mock.timers.tick(89_999);
  assert.equal(calls[0].signal.aborted, false);
  context.mock.timers.tick(1);
  await rejected;
  assert.equal(calls[0].signal.aborted, true);
  assert.equal(calls.length, 1);
});

test("per-request timeouts override the client timeout", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { client, calls } = recordingClient([() => new Promise(() => {})], { timeoutMs: 1_000 });
  const rejected = assert.rejects(client.connect({ timeoutMs: 10 }), expectError("timeout"));
  context.mock.timers.tick(9);
  assert.equal(calls[0].signal.aborted, false);
  context.mock.timers.tick(1);
  await rejected;
});

test("configured timeouts apply when no override is supplied", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { client } = recordingClient([() => new Promise(() => {})], { timeoutMs: 10 });
  const rejected = assert.rejects(client.connect(), expectError("timeout"));
  context.mock.timers.tick(10);
  await rejected;
});

test("large finite timeouts do not overflow Node timers", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { client, calls } = recordingClient([() => new Promise(() => {})], { timeoutMs: 2_147_483_650 });
  const rejected = assert.rejects(client.connect(), expectError("timeout"));
  context.mock.timers.tick(2_147_483_647);
  assert.equal(calls[0].signal.aborted, false);
  context.mock.timers.tick(3);
  await rejected;
});

test("timeouts and caller cancellation cover response body reads", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  for (const code of ["timeout", "aborted"]) {
    const controller = new AbortController();
    const started = Promise.withResolvers();
    const response = new Response();
    response.text = () => {
      started.resolve();
      return new Promise(() => {});
    };
    const { client, calls } = recordingClient([response], { timeoutMs: 10 });
    const rejected = assert.rejects(client.connect({ signal: controller.signal }), expectError(code));
    await started.promise;
    if (code === "timeout") context.mock.timers.tick(10);
    else controller.abort();
    await rejected;
    assert.equal(calls[0].signal.aborted, true);
    assert.equal(calls.length, 1);
  }
});

test("successful requests clear their timeout", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { client, calls } = recordingClient([json({ token })], { timeoutMs: 10 });
  await client.connect();
  context.mock.timers.tick(10);
  assert.equal(calls[0].signal.aborted, false);
});

test("invalid timeout overrides fail before HTTP requests", async () => {
  for (const timeoutMs of [0, -1, Infinity, NaN, null, "10"]) {
    const { client, calls } = recordingClient([]);
    await assert.rejects(client.connect({ timeoutMs }), TypeError);
    assert.equal(calls.length, 0);
  }
});

test("aborted logout still clears the session", async () => {
  const { client, calls } = recordingClient([json({ token })]);
  await client.connect();
  await assert.rejects(client.disconnect({ signal: AbortSignal.abort() }), expectError("aborted"));
  await assert.rejects(client.disconnect(), expectError("session"));
  assert.equal(calls.length, 1);
});
