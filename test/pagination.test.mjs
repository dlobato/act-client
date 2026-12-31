import assert from "node:assert/strict";
import test from "node:test";
import { token, json, recordingClient, expectError } from "./helpers.mjs";

test("pagination advances by returned page sizes and preserves every filter", async () => {
  const filters = { name: "campus & branch", user: "owner+team", topology_definition: "topo/file.yaml", state: 0 };
  const options = { pageSize: 5, offset: 0 };
  const { client, calls } = recordingClient([
    json({ token }),
    json({ result: [{ id: "one" }], pageSize: 1, pageOffset: 0, total: 3 }),
    json({ result: [{ id: "two" }, { id: "three" }], pageSize: 2, pageOffset: 1, total: 3 }),
  ]);
  await client.connect();
  assert.deepEqual(await client.listLabs(filters, options), [{ id: "one" }, { id: "two" }, { id: "three" }]);
  const pages = calls.slice(1);
  assert.deepEqual(
    pages.map((call) => call.url.searchParams.get("offset")),
    ["0", "1"],
  );
  assert.deepEqual(
    pages.map((call) => call.url.searchParams.get("pageSize")),
    ["5", "1"],
  );
  for (const call of pages) {
    assert.equal(call.method, "GET");
    assert.equal(call.headers.Authorization, `Bearer ${token}`);
    for (const [key, value] of Object.entries(filters)) assert.equal(call.url.searchParams.get(key), String(value));
  }
  assert.deepEqual(options, { pageSize: 5, offset: 0 });
  assert.equal(filters.state, 0);
});

test("filtered total stops pagination without using resource_total", async () => {
  const { client, calls } = recordingClient([
    json({ token }),
    json({ result: [{ id: "one" }, { id: "two" }], total: 3, resource_total: 100 }),
    json({ result: [{ id: "three" }], total: 3, resource_total: 100 }),
  ]);
  await client.connect();
  assert.equal((await client.listLabs({ user: "owner" }, { pageSize: 2 })).length, 3);
  assert.equal(calls.length, 3);
  assert.deepEqual(
    calls.slice(1).map((call) => call.url.searchParams.get("offset")),
    ["0", "2"],
  );
});

test("short pages without a reported size never skip records", async () => {
  const records = Array.from({ length: 250 }, (_, id) => ({ id: String(id) }));
  const page = ({ url }) => {
    const offset = Number(url.searchParams.get("offset"));
    return json({ result: records.slice(offset, offset + 100), total: 250 });
  };
  const { client, calls } = recordingClient([json({ token }), page, page, page]);
  await client.connect();
  assert.deepEqual(await client.listLabs(), records);
  assert.deepEqual(
    calls.slice(1).map((call) => call.url.searchParams.get("offset")),
    ["0", "100", "200"],
  );
});

test("missing totals continue through short pages until an empty result", async () => {
  const { client, calls } = recordingClient([
    json({ token }),
    json({ result: [{ id: "one" }], pageSize: 2 }),
    json({ result: [{ id: "two" }], pageSize: 2 }),
    json({ result: [], pageSize: 2 }),
  ]);
  await client.connect();
  assert.deepEqual(await client.listLabs(), [{ id: "one" }, { id: "two" }]);
  assert.deepEqual(
    calls.slice(1).map((call) => call.url.searchParams.get("offset")),
    ["0", "2", "4"],
  );
  assert.equal(calls[1].url.searchParams.get("pageSize"), "200");
});

test("empty pages stop immediately with or without total metadata", async () => {
  for (const metadata of [{}, { total: 0 }, { total: 100 }]) {
    const { client, calls } = recordingClient([json({ token }), json({ result: [], ...metadata })]);
    await client.connect();
    assert.deepEqual(await client.listLabs(), []);
    assert.equal(calls.length, 2);
  }
});

test("the requested initial offset contributes to reaching the total", async () => {
  const { client, calls } = recordingClient([
    json({ token }),
    json({ result: [{ id: "eleven" }, { id: "twelve" }], total: 12 }),
  ]);
  await client.connect();
  assert.equal((await client.listLabs({}, { offset: 10, pageSize: 2 })).length, 2);
  assert.equal(calls[1].url.searchParams.get("offset"), "10");
  assert.equal(calls.length, 2);
});

test("malformed envelopes and pagination metadata fail without another page", async () => {
  const badPages = [
    {},
    { result: null },
    { result: {} },
    { result: [null] },
    { result: [[]] },
    { result: ["record"] },
    ...[0, -1, 1.5, "2", null, Number.MAX_SAFE_INTEGER + 1].map((pageSize) => ({ result: [], pageSize })),
    ...[-1, 1.5, "2", null, Number.MAX_SAFE_INTEGER + 1].map((total) => ({ result: [], total })),
    ...[1, -1, "0", null].map((pageOffset) => ({ result: [], pageOffset })),
    { result: [{}, {}], pageSize: 1 },
  ];
  for (const page of badPages) {
    const { client, calls } = recordingClient([json({ token }), json(page)]);
    await client.connect();
    await assert.rejects(client.listLabs(), expectError("response"));
    assert.equal(calls.length, 2);
  }
});

test("offset overflow fails rather than repeating an offset", async () => {
  const { client, calls } = recordingClient([json({ token }), json({ result: [{}], pageSize: 2 })]);
  await client.connect();
  await assert.rejects(client.listLabs({}, { offset: Number.MAX_SAFE_INTEGER }), expectError("response"));
  assert.equal(calls.length, 2);
});

test("invalid page options and filters fail before list requests", async () => {
  const { client, calls } = recordingClient([json({ token })]);
  await client.connect();
  for (const pageSize of [0, -1, 1.5, Infinity, null, "2"]) {
    await assert.rejects(client.listLabs({}, { pageSize }), TypeError);
  }
  for (const offset of [-1, 1.5, Infinity, null, "0"]) {
    await assert.rejects(client.listLabs({}, { offset }), TypeError);
  }
  for (const state of [-1, 1.5, "Ready", null]) {
    await assert.rejects(client.listLabs({ state }), TypeError);
  }
  await assert.rejects(client.listLabs({ name: {} }), TypeError);
  assert.equal(calls.length, 1);
});

test("all pages share caller cancellation", async () => {
  const controller = new AbortController();
  const secondPage = Promise.withResolvers();
  const { client, calls } = recordingClient([
    json({ token }),
    json({ result: [{ id: "one" }], pageSize: 1 }),
    () => {
      secondPage.resolve();
      return new Promise(() => {});
    },
  ]);
  await client.connect();
  const rejected = assert.rejects(client.listLabs({}, { signal: controller.signal }), expectError("aborted"));
  await secondPage.promise;
  controller.abort();
  await rejected;
  assert.equal(calls.length, 3);
  assert.equal(calls[2].signal.aborted, true);
});
