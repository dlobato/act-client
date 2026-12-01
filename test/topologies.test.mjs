import assert from "node:assert/strict";
import test from "node:test";
import { token, json, recordingClient } from "./helpers.mjs";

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
