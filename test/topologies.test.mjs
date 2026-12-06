import assert from "node:assert/strict";
import test from "node:test";
import { token, json, recordingClient, expectError } from "./helpers.mjs";

test("topology queries preserve filters and zero device counts across pages", async () => {
  const filters = {
    name: "campus & branch",
    created_by: "owner+team",
    topology_pathname: "campus.yaml",
    diagram_pathname: "campus.png",
    device_count: 0,
  };
  const first = { id: "topology-one", topology: null, topology_pathname: "campus.yaml" };
  const second = { id: "topology-two", topology: null, future_field: { value: 0 } };
  const { client, calls } = recordingClient([
    json({ token }),
    json({ result: [first], pageSize: 1, total: 2 }),
    json({ result: [second], pageSize: 1, total: 2 }),
  ]);
  await client.connect();
  assert.deepEqual(await client.listTopologies(filters), [first, second]);
  for (const call of calls.slice(1)) {
    assert.equal(call.method, "GET");
    assert.equal(call.url.pathname, "/rest/v1/topologies");
    for (const [key, value] of Object.entries(filters)) assert.equal(call.url.searchParams.get(key), String(value));
  }
});

test("global topology search omits the owner filter", async () => {
  const { client, calls } = recordingClient([json({ token, user_name: "owner" }), json({ result: [] })]);
  await client.connect();
  await client.listTopologies({ name: "campus" });
  assert.equal(calls[1].url.searchParams.get("created_by"), null);
  assert.equal(calls[1].url.searchParams.get("name"), "campus");
});

test("topology details preserve nested fields and filenames for lab creation", async () => {
  const detail = {
    id: "topology/one",
    topology_pathname: "campus.yaml",
    topology: { veos: { password: "synthetic-device-password" }, nodes: [] },
  };
  const { client, calls } = recordingClient([json({ token }), json(detail), json({ id: "operation-one" })]);
  await client.connect();
  const topology = await client.getTopology("topology/one");
  assert.deepEqual(topology, detail);
  assert.equal(calls[1].url.pathname, "/rest/v1/topologies/topology%2Fone");
  assert.equal(calls[1].method, "GET");
  await client.createLab({ name: "one", topology_definition: topology.topology_pathname });
  assert.equal(JSON.parse(calls[2].body).topology_definition, "campus.yaml");
});

test("topology IDs and numeric filters are validated", async () => {
  const { client, calls } = recordingClient([json({ token })]);
  await client.connect();
  for (const id of ["", " ", ".", "..", null]) await assert.rejects(client.getTopology(id), TypeError);
  for (const device_count of [-1, 1.5, null, "0"])
    await assert.rejects(client.listTopologies({ device_count }), TypeError);
  assert.equal(calls.length, 1);
});

test("topology mutations send JSON once and return operation receipts without polling", async () => {
  const operation = { id: "op-one", is_completed: false, status: "Pending" };
  const { client, calls } = recordingClient([json({ token }), json(operation), json(operation), json(operation)]);
  await client.connect();
  const file = { nodes: [{ hostname: "leaf-one" }] };
  assert.deepEqual(await client.createTopology({ name: "ci", file }), operation);
  assert.deepEqual(JSON.parse(calls[1].body), { name: "ci", description: "", file });
  assert.equal(calls[1].method, "POST");
  assert.equal(calls[1].url.pathname, "/rest/v1/topologies");
  await client.createTopology({ name: "ci", file, description: "temporary" });
  assert.equal(JSON.parse(calls[2].body).description, "temporary");
  assert.deepEqual(await client.deleteTopology("topology/one"), operation);
  assert.equal(calls[3].method, "DELETE");
  assert.equal(calls[3].url.pathname, "/rest/v1/topologies/topology%2Fone");
  assert.equal(calls.length, 4);
});

test("invalid topology mutations fail before requests", async () => {
  const { client, calls } = recordingClient([json({ token })]);
  await client.connect();
  for (const input of [
    {},
    { name: "", file: {} },
    { name: " ", file: {} },
    ...[null, [], "document", 1].map((file) => ({ name: "ci", file })),
    { name: "ci", file: {}, description: null },
  ])
    await assert.rejects(client.createTopology(input), TypeError);
  for (const id of ["", " ", ".", "..", null]) await assert.rejects(client.deleteTopology(id), TypeError);
  assert.equal(calls.length, 1);
});

test("topology updates send only file once and preserve document values and returned fields", async () => {
  const file = { nodes: [{ name: "second" }, { name: "first" }], future: { value: false, empty: null } };
  const operation = { id: "op-one", status: "Pending", is_completed: false, future: { retained: true } };
  const record = { id: "topology/one", topology: file, version: 2 };
  const { client, calls } = recordingClient([
    json({ token }),
    json(operation),
    json(record),
    new Response(null, { status: 204 }),
  ]);
  await client.connect();
  assert.deepEqual(
    await client.updateTopology("topology/one", { file, name: "ignored", diagram: "ignored" }),
    operation,
  );
  assert.deepEqual(await client.updateTopology("topology/one", { file: {} }), record);
  assert.equal(await client.updateTopology("topology/one", { file: { nodes: [] } }), undefined);
  assert.deepEqual(
    calls.slice(1).map(({ method, url, body }) => [method, url.pathname, JSON.parse(body)]),
    [
      ["PATCH", "/rest/v1/topologies/topology%2Fone", { file }],
      ["PATCH", "/rest/v1/topologies/topology%2Fone", { file: {} }],
      ["PATCH", "/rest/v1/topologies/topology%2Fone", { file: { nodes: [] } }],
    ],
  );
});

test("topology updates reject invalid IDs and document shapes before any request", async () => {
  const { client, calls } = recordingClient([json({ token })]);
  await client.connect();
  for (const id of ["", " ", ".", "..", null, 1]) {
    await assert.rejects(client.updateTopology(id, { file: {} }), TypeError);
  }
  for (const input of [undefined, null, [], {}, ...[null, [], "nodes: []", 1, false].map((file) => ({ file }))]) {
    await assert.rejects(client.updateTopology("one", input), TypeError);
  }
  assert.equal(calls.length, 1);
});

test("topology update failures and cancellation never repeat the mutation", async () => {
  const { client, calls } = recordingClient([json({ token }), json({}, 409)]);
  await client.connect();
  await assert.rejects(
    client.updateTopology("one", { file: {} }, { signal: AbortSignal.abort() }),
    expectError("aborted"),
  );
  await assert.rejects(client.updateTopology("one", { file: {} }), expectError("http", 409));
  assert.equal(calls.length, 2);
  for (const aborted of [false, true]) {
    const controller = new AbortController();
    const timed = recordingClient([json({ token }), () => new Promise(() => {})]);
    await timed.client.connect();
    const pending = timed.client.updateTopology("one", { file: {} }, { timeoutMs: 20, signal: controller.signal });
    const rejected = assert.rejects(pending, expectError(aborted ? "aborted" : "timeout"));
    if (aborted) controller.abort();
    await rejected;
    assert.equal(timed.calls.length, 2);
    assert.equal(timed.calls[1].signal.aborted, true);
  }
});

test("topology cancellation and HTTP failures never repeat mutations", async () => {
  const { client, calls } = recordingClient([json({ token }), json({}, 409)]);
  await client.connect();
  await assert.rejects(
    client.createTopology({ name: "ci", file: {} }, { signal: AbortSignal.abort() }),
    expectError("aborted"),
  );
  await assert.rejects(client.deleteTopology("in-use"), expectError("http", 409));
  assert.equal(calls.length, 2);
  const timed = recordingClient([json({ token }), () => new Promise(() => {})]);
  await timed.client.connect();
  await assert.rejects(timed.client.createTopology({ name: "ci", file: {} }, { timeoutMs: 5 }), expectError("timeout"));
  assert.equal(timed.calls.length, 2);
});
