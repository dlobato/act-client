import assert from "node:assert/strict";
import test from "node:test";
import { token, json, recordingClient, expectError } from "./helpers.mjs";

test("operation reads preserve completion and failure status without polling", async () => {
  for (const operation of [
    { id: "operation/one", is_completed: false, status: "Pending", result: null },
    { id: "operation/one", is_completed: true, status: "Failed", result: { synthetic_failure: true } },
  ]) {
    const { client, calls } = recordingClient([json({ token }), json(operation)]);
    await client.connect();
    assert.deepEqual(await client.getOperation("operation/one"), operation);
    assert.equal(calls[1].method, "GET");
    assert.equal(calls[1].url.pathname, "/rest/v1/operations/operation%2Fone");
    assert.equal(calls.length, 2);
  }
});

test("operation IDs are validated and missing operations fail explicitly", async () => {
  const { client, calls } = recordingClient([json({ token }), json({}, 404)]);
  await client.connect();
  for (const id of ["", " ", ".", "..", null]) await assert.rejects(client.getOperation(id), TypeError);
  assert.equal(calls.length, 1);
  await assert.rejects(client.getOperation("missing"), expectError("http", 404));
});

test("explicit waits preserve final records including failed completion", async () => {
  for (const status of ["Completed", "Failed"]) {
    const final = { id: "operation/one", status, is_completed: true, result: { id: "resource-one" } };
    const { client, calls } = recordingClient([
      json({ token }),
      json({ status: "Pending", is_completed: false }),
      json(final),
    ]);
    await client.connect();
    assert.deepEqual(await client.waitForOperation("operation/one", { pollIntervalMs: 1 }), final);
    assert.deepEqual(
      calls.slice(1).map((call) => [call.method, call.url.pathname]),
      [
        ["GET", "/rest/v1/operations/operation%2Fone"],
        ["GET", "/rest/v1/operations/operation%2Fone"],
      ],
    );
  }
});

test("an already completed operation returns immediately with default wait parameters", async () => {
  const operation = { is_completed: true, status: "Completed", result: ["future-result-shape"] };
  const { client, calls } = recordingClient([json({ token }), json(operation)]);
  await client.connect();
  assert.deepEqual(await client.waitForOperation("one"), operation);
  assert.equal(calls.length, 2);
});

test("waits reject malformed status records and request failures without retry", async () => {
  for (const response of [
    json({}),
    json({ status: "Pending", is_completed: "false" }),
    json({ status: "", is_completed: true }),
    json({ status: 1, is_completed: true }),
    json({}, 503),
    () => {
      throw new Error("synthetic-transport-secret");
    },
  ]) {
    const { client, calls } = recordingClient([json({ token }), response]);
    await client.connect();
    await assert.rejects(client.waitForOperation("one"), (error) => {
      assert.equal(error.name, "ACTError");
      assert.doesNotMatch(String(error), /synthetic-transport-secret/u);
      return true;
    });
    assert.equal(calls.length, 2);
  }
});

test("invalid wait parameters fail before operation requests", async () => {
  const { client, calls } = recordingClient([json({ token })]);
  await client.connect();
  for (const key of ["waitTimeoutMs", "pollIntervalMs", "timeoutMs"]) {
    for (const value of [0, -1, Infinity, NaN, null, "10"])
      await assert.rejects(client.waitForOperation("one", { [key]: value }), TypeError);
  }
  for (const id of ["", " ", ".", ".."]) await assert.rejects(client.waitForOperation(id), TypeError);
  assert.equal(calls.length, 1);
});

test("wait deadlines cover active reads and delays", async () => {
  for (const blocked of [true, false]) {
    const { client, calls } = recordingClient([
      json({ token }),
      blocked ? () => new Promise(() => {}) : json({ status: "Pending", is_completed: false }),
    ]);
    await client.connect();
    await assert.rejects(
      client.waitForOperation("one", { waitTimeoutMs: 15, pollIntervalMs: 1000 }),
      expectError("timeout"),
    );
    assert.equal(calls.length, 2);
    if (blocked) assert.equal(calls[1].signal.aborted, true);
  }
});

test("wait cancellation covers active requests and polling delays", async () => {
  for (const blocked of [true, false]) {
    const controller = new AbortController();
    const { client, calls } = recordingClient([
      json({ token }),
      blocked ? () => new Promise(() => {}) : json({ status: "Pending", is_completed: false }),
    ]);
    await client.connect();
    const pending = client.waitForOperation("one", { signal: controller.signal });
    const rejected = assert.rejects(pending, expectError("aborted"));
    await new Promise((resolve) => setTimeout(resolve, 5));
    controller.abort(new Error("synthetic-cancellation-secret"));
    await rejected;
    assert.equal(calls.length, 2);
  }
});

test("an already cancelled wait sends no operation request", async () => {
  const { client, calls } = recordingClient([json({ token })]);
  await client.connect();
  await assert.rejects(client.waitForOperation("one", { signal: AbortSignal.abort() }), expectError("aborted"));
  assert.equal(calls.length, 1);
});

test("waits honor a shorter per-request timeout", async () => {
  const { client, calls } = recordingClient([json({ token }), () => new Promise(() => {})]);
  await client.connect();
  await assert.rejects(client.waitForOperation("one", { timeoutMs: 5, waitTimeoutMs: 1000 }), expectError("timeout"));
  assert.equal(calls.length, 2);
});
