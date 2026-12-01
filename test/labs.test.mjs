import assert from "node:assert/strict";
import test from "node:test";
import { LAB_STATES } from "../dist/index.js";
import { token, json, recordingClient, expectError } from "./helpers.mjs";

test("lab state constants retain the actrac values, including Ready as zero", () => {
  assert.deepEqual(LAB_STATES, {
    READY: 0,
    PENDING: 1,
    RUNNING: 2,
    STOPPING: 3,
    STOPPED: 4,
    DEPLOYING: 5,
    UNDEPLOYING: 6,
    REBOOTING: 7,
    STARTING: 8,
    FAILED: 9,
    DEPLOYMENT_FAILED: 10,
    NODE_QUOTA_REACHED: 11,
    CONFIGURING: 12,
  });
});

test("lab retrieval preserves nullable list fields and unknown detail fields", async () => {
  const summary = { id: "lab-one", name: "example", devices: null, state: 0, future_field: { value: true } };
  const detail = { ...summary, devices: { veos: [{ name: "leaf-one" }] }, attributes: { locked: false } };
  const { client, calls } = recordingClient([json({ token }), json({ result: [summary], total: 1 }), json(detail)]);
  await client.connect();
  assert.deepEqual(await client.listLabs({ state: LAB_STATES.READY }), [summary]);
  assert.equal(calls[1].url.searchParams.get("state"), "0");
  assert.deepEqual(await client.getLab("lab-one"), detail);
  assert.equal(calls[2].url.pathname, "/rest/v1/labs/lab-one");
  assert.equal(calls[2].method, "GET");
});

test("resource IDs stay in one encoded path segment", async () => {
  for (const id of ["a/b", "a?x=1#fragment", "a\\b", "%2e%2e", "lab with spaces", "láb"]) {
    const { client, calls } = recordingClient([json({ token }), json({ id })]);
    await client.connect();
    assert.deepEqual(await client.getLab(id), { id });
    assert.equal(calls[1].url.pathname, `/rest/v1/labs/${encodeURIComponent(id)}`);
    assert.equal(calls[1].url.search, "");
    assert.equal(calls[1].url.hash, "");
  }
});

test("empty IDs, dot segments, and nonstring IDs fail before requests", async () => {
  const { client, calls } = recordingClient([json({ token })]);
  await client.connect();
  for (const id of ["", " ", ".", "..", null, undefined, 1]) {
    await assert.rejects(client.getLab(id), TypeError);
  }
  assert.equal(calls.length, 1);
});

test("resource requests require a connection", async () => {
  const { client, calls } = recordingClient([]);
  await assert.rejects(client.getLab("one"), expectError("session"));
  await assert.rejects(client.listLabs(), expectError("session"));
  assert.equal(calls.length, 0);
});

test("missing labs fail explicitly and successful empty details return undefined", async () => {
  const { client } = recordingClient([json({ token }), json({}, 404), new Response(null, { status: 204 })]);
  await client.connect();
  await assert.rejects(client.getLab("missing"), expectError("http", 404));
  assert.equal(await client.getLab("empty"), undefined);
});

test("lab creation sends only supported fields with a default empty description", async () => {
  const operation = { id: "operation-one", is_completed: false, status: "Pending", future_field: true };
  const { client, calls } = recordingClient([json({ token }), json(operation, 201), json(operation)]);
  await client.connect();
  assert.deepEqual(
    await client.createLab({ name: "campus", topology_definition: "campus.yaml", ignored: "value" }),
    operation,
  );
  assert.deepEqual(JSON.parse(calls[1].body), { name: "campus", description: "", topology_definition: "campus.yaml" });
  assert.equal(calls[1].method, "POST");
  assert.equal(calls[1].url.pathname, "/rest/v1/labs");
  await client.createLab({ name: "branch", topology_definition: "branch.yaml", description: "test lab" });
  assert.equal(JSON.parse(calls[2].body).description, "test lab");
  assert.equal(calls.length, 3);
});

test("lab updates preserve empty descriptions and omit undefined fields", async () => {
  const { client, calls } = recordingClient([json({ token }), json({}), json({}), json({})]);
  await client.connect();
  await client.updateLab("lab/one", { description: "", name: undefined });
  await client.updateLab("lab/one", { name: "renamed" });
  await client.updateLab("lab/one", { name: "renamed", description: "details" });
  assert.deepEqual(
    calls.slice(1).map((call) => JSON.parse(call.body)),
    [{ description: "" }, { name: "renamed" }, { name: "renamed", description: "details" }],
  );
  for (const call of calls.slice(1)) {
    assert.equal(call.method, "PATCH");
    assert.equal(call.url.pathname, "/rest/v1/labs/lab%2Fone");
  }
});

test("invalid creation fields and empty or invalid updates fail before mutations", async () => {
  const { client, calls } = recordingClient([json({ token })]);
  await client.connect();
  for (const input of [
    {},
    { name: "one" },
    { topology_definition: "one.yaml" },
    ...["", " ", null, 12].map((name) => ({ name, topology_definition: "one.yaml" })),
    ...["", " ", null, {}].map((topology_definition) => ({ name: "one", topology_definition })),
    { name: "one", topology_definition: "one.yaml", description: null },
  ])
    await assert.rejects(client.createLab(input), TypeError);
  for (const input of [
    {},
    { name: undefined },
    { name: "" },
    { name: " " },
    { name: null },
    { description: null },
    { description: 12 },
  ]) {
    await assert.rejects(client.updateLab("one", input), TypeError);
  }
  assert.equal(calls.length, 1);
});

test("delete and lifecycle actions use encoded IDs and return without polling", async () => {
  for (const [method, verb, action] of [
    ["deleteLab", "DELETE", ""],
    ["deployLab", "POST", "/deploy"],
    ["undeployLab", "POST", "/undeploy"],
    ["startLab", "POST", "/start"],
    ["stopLab", "POST", "/stop"],
  ]) {
    const operation = { id: "operation-one", is_completed: false, status: "Pending" };
    const { client, calls } = recordingClient([json({ token }), json(operation)]);
    await client.connect();
    assert.deepEqual(await client[method]("lab/one"), operation);
    assert.equal(calls[1].method, verb);
    assert.equal(calls[1].url.pathname, `/rest/v1/labs/lab%2Fone${action}`);
    assert.equal(calls[1].body, undefined);
    assert.equal(calls.length, 2);
    await assert.rejects(client[method](".."), TypeError);
    assert.equal(calls.length, 2);
  }
});

test("failed mutations are sent at most once", async () => {
  for (const failure of [
    json({}, 503),
    () => {
      throw new Error("offline");
    },
  ]) {
    const { client, calls } = recordingClient([json({ token }), failure]);
    await client.connect();
    await assert.rejects(client.createLab({ name: "one", topology_definition: "one.yaml" }));
    assert.equal(calls.length, 2);
  }
});

test("mutations pass cancellation through before sending", async () => {
  const { client, calls } = recordingClient([json({ token })]);
  await client.connect();
  await assert.rejects(
    client.createLab({ name: "one", topology_definition: "one.yaml" }, { signal: AbortSignal.abort() }),
    expectError("aborted"),
  );
  assert.equal(calls.length, 1);
});
