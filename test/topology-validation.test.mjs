import assert from "node:assert/strict";
import test from "node:test";
import { getTopologyValidationFailure } from "../dist/index.js";
import { json, recordingClient, token } from "./helpers.mjs";

const message =
  "The following issues were found with the topology format:\n" +
  "    Topology key probe1:instance_type contains a value (synthetic-invalid-size) that is not allowed\n" +
  "    Topology key probe1:ip_addr contains an invalid value\n" +
  "    Topology key probe1:node_type contains a value (synthetic-invalid-type) that is not allowed";

const result = Object.freeze({
  schema_type: "error",
  operation: "validate_topology_definition",
  error: message,
  schema_version: "0.1.0",
  error_code: 500,
  future: Object.freeze({ retained: true }),
});

test("topology validation diagnostics preserve the entire original result without mutation", () => {
  for (const status of ["Failed", "failed", "FAILED", "FaIlEd"]) {
    const operation = Object.freeze({ is_completed: true, status, result });
    const diagnostic = getTopologyValidationFailure(operation);
    assert.equal(diagnostic, result);
    assert.equal(diagnostic.error, message);
    assert.equal(diagnostic.future, result.future);
  }
  const minimal = Object.freeze({
    schema_type: "error",
    operation: "validate_topology_definition",
    error: "  issue\n",
  });
  assert.equal(getTopologyValidationFailure({ is_completed: true, status: "Failed", result: minimal }), minimal);
});

test("unrecognized and malformed validation operations return no diagnostic", () => {
  const valid = { is_completed: true, status: "Failed", result };
  for (const operation of [
    undefined,
    null,
    [],
    "failure",
    {},
    ...[false, "true", undefined].map((is_completed) => ({ ...valid, is_completed })),
    ...["Pending", "Completed", "", null, 1].map((status) => ({ ...valid, status })),
    ...[
      undefined,
      null,
      [],
      "error",
      {},
      { ...result, schema_type: "other" },
      { ...result, operation: "deploy_lab" },
      ...[undefined, null, 1, "", " \n"].map((error) => ({ ...result, error })),
    ].map((result) => ({ ...valid, result })),
  ]) {
    assert.equal(getTopologyValidationFailure(operation), undefined);
  }
});

test("accepted updates retain asynchronous validation failures through operation reads and waits", async () => {
  const receipt = { schema_type: "operation_resource", id: "operation/one", is_completed: false, status: "Pending" };
  const failed = { ...receipt, is_completed: true, status: "Failed", result };
  const { client, calls } = recordingClient([json({ token }), json(receipt), json(failed), json(failed)]);
  await client.connect();
  assert.deepEqual(await client.updateTopology("topology-one", { file: { nodes: [] } }), receipt);
  assert.equal(calls.length, 2);
  assert.deepEqual(await client.getOperation(receipt.id), failed);
  const observed = await client.waitForOperation(receipt.id);
  assert.deepEqual(observed, failed);
  assert.deepEqual(getTopologyValidationFailure(observed), result);
  assert.equal(getTopologyValidationFailure(observed).error_code, 500);
  assert.deepEqual(
    calls.slice(1).map(({ method }) => method),
    ["PATCH", "GET", "GET"],
  );
});
