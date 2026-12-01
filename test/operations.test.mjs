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
