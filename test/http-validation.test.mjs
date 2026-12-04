import assert from "node:assert/strict";
import { inspect } from "node:util";
import test from "node:test";
import { ACTError } from "../dist/index.js";
import { apiKey, token, json, recordingClient, expectError } from "./helpers.mjs";

const issue = { loc: ["body", "file"], msg: "Input should be a valid dictionary", type: "dict_type" };

async function rejectedResponse(response) {
  const { client, calls } = recordingClient([json({ token }), response]);
  await client.connect();
  let error;
  await assert.rejects(client.updateTopology("one", { file: {} }), (caught) => {
    assert.ok(caught instanceof ACTError);
    assert.equal(caught.code, "http");
    assert.equal(caught.status, response.status);
    assert.equal(caught.method, "PATCH");
    assert.equal(caught.path, "/topologies/one");
    error = caught;
    return true;
  });
  assert.equal(calls.length, 2);
  return error;
}

test("HTTP 422 diagnostics preserve only valid selected fields and their order", async () => {
  const indexed = { loc: ["body", "nodes", 0, "name"], msg: "  second issue\n", type: "value_error" };
  const detail = [
    { ...issue, input: { password: "synthetic-input" }, ctx: { token }, url: "synthetic-url", extra: apiKey },
    null,
    [],
    "issue",
    {},
    { ...issue, loc: "body.file" },
    ...[null, false, 1.5, Infinity, {}, []].map((segment) => ({ ...issue, loc: [segment] })),
    ...["", " \n", null, 1].flatMap((value) => [
      { ...issue, msg: value },
      { ...issue, type: value },
    ]),
    indexed,
  ];
  const error = await rejectedResponse(json({ detail, password: "synthetic-body" }, 422));
  assert.equal(error.message, "PATCH /topologies/one failed (http 422)");
  assert.deepEqual(error.validationIssues, [issue, indexed]);
  assert.deepEqual(Object.keys(error.validationIssues[0]), ["loc", "msg", "type"]);
  assert.equal(error.cause, undefined);
});

test("validation accessor copies and freezes caller input without changing the original error constructor", () => {
  const loc = ["body", "file"];
  const input = { ...issue, loc, input: "synthetic-discarded" };
  const issues = [input];
  const error = new ACTError("http", "PATCH", "/topologies/one", 422, issues);
  assert.notEqual(error.validationIssues, issues);
  assert.notEqual(error.validationIssues[0], input);
  assert.notEqual(error.validationIssues[0].loc, loc);
  loc.push("changed");
  input.msg = "changed";
  issues.push(issue);
  assert.deepEqual(error.validationIssues, [issue]);
  assert.ok(Object.isFrozen(error.validationIssues));
  assert.ok(Object.isFrozen(error.validationIssues[0]));
  assert.ok(Object.isFrozen(error.validationIssues[0].loc));
  assert.equal(Object.getOwnPropertyDescriptor(ACTError.prototype, "validationIssues").enumerable, false);
  assert.equal(Object.hasOwn(error, "validationIssues"), false);
  for (const constructed of [
    new ACTError("http", "GET", "/labs", 404),
    new ACTError("http", "GET", "/labs", 500, [issue]),
    new ACTError("network", "GET", "/labs", 422, [issue]),
    ...[undefined, null, {}, [], [null], [{ ...issue, loc: [Infinity] }], [{ ...issue, loc: new Array(1) }]].map(
      (value) => new ACTError("http", "PATCH", "/topologies/one", 422, value),
    ),
  ])
    assert.equal(constructed.validationIssues, undefined);
});

test("default error output excludes diagnostic contents even after explicit access", async () => {
  const secrets = [apiKey, token, "synthetic-password", "synthetic-location", "synthetic-type"];
  const error = await rejectedResponse(
    json(
      {
        detail: [
          {
            loc: ["body", secrets[3]],
            msg: secrets.slice(0, 3).join(" "),
            type: secrets[4],
            input: { password: secrets[2] },
            ctx: { token },
          },
        ],
      },
      422,
    ),
  );
  assert.equal(error.validationIssues[0].msg, secrets.slice(0, 3).join(" "));
  for (const output of [
    String(error),
    error.stack,
    JSON.stringify(error),
    inspect(error),
    inspect(error, { showHidden: true }),
  ]) {
    for (const secret of secrets) assert.ok(!output.includes(secret));
  }
  assert.equal(error.cause, undefined);
  assert.deepEqual(Object.keys(error), ["code", "method", "path", "status", "name"]);
});

test("unusable error bodies preserve the HTTP failure without diagnostics", async () => {
  assert.equal((await rejectedResponse(new Response(null, { status: 422 }))).validationIssues, undefined);
  for (const body of ["{bad json", "null", "[]", '"text"', "{}", '{"detail":"invalid"}', '{"detail":[{}]}']) {
    const error = await rejectedResponse(
      new Response(body, { status: 422, headers: { "Content-Type": "application/json" } }),
    );
    assert.equal(error.validationIssues, undefined);
  }
  for (const status of [302, 401, 404, 409, 500, 503]) {
    const error = await rejectedResponse(json({ detail: [issue] }, status));
    assert.equal(error.validationIssues, undefined);
  }
});

test("only JSON media types expose diagnostics and unsupported streams are canceled", async () => {
  for (const mediaType of [
    "application/json",
    "Application/JSON; charset=utf-8",
    "application/problem+json",
    "application/vnd.api+json; charset=UTF-8",
  ]) {
    const error = await rejectedResponse(
      new Response(JSON.stringify({ detail: [issue] }), { status: 422, headers: { "Content-Type": mediaType } }),
    );
    assert.deepEqual(error.validationIssues, [issue]);
  }
  for (const mediaType of ["text/plain", "text/json", "application/json-extra", "application/json invalid", ""]) {
    let canceled = false;
    const body = new ReadableStream({
      cancel() {
        canceled = true;
      },
    });
    const response = new Response(body, { status: 422, headers: { "Content-Type": mediaType } });
    const error = await rejectedResponse(response);
    assert.equal(error.validationIssues, undefined);
    assert.equal(canceled, true);
    assert.equal(response.body.locked, false);
  }
});

test("diagnostic size limits count received bytes and reject overflow without partial details", async () => {
  const base = JSON.stringify({ detail: [issue], padding: "" });
  for (const size of [65_536, 65_537]) {
    let canceled = false;
    const bytes = new TextEncoder().encode(
      JSON.stringify({ detail: [issue], padding: "x".repeat(size - Buffer.byteLength(base)) }),
    );
    assert.equal(bytes.byteLength, size);
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes);
        if (size === 65_536) controller.close();
      },
      cancel() {
        canceled = true;
      },
    });
    // Leave oversized streams open to prove that overflow does not await EOF.
    const response = new Response(body, {
      status: 422,
      headers: { "Content-Type": "application/json", "Content-Length": size === 65_536 ? "999999" : "1" },
    });
    const error = await rejectedResponse(response);
    assert.deepEqual(error.validationIssues, size === 65_536 ? [issue] : undefined);
    assert.equal(canceled, size > 65_536);
    assert.equal(response.body.locked, false);
  }
  const multibyte = JSON.stringify({ detail: [issue], padding: "é".repeat(40_000) });
  assert.ok(multibyte.length < 65_536);
  assert.ok(Buffer.byteLength(multibyte) > 65_536);
  assert.equal(
    (await rejectedResponse(new Response(multibyte, { status: 422, headers: { "Content-Type": "application/json" } })))
      .validationIssues,
    undefined,
  );
});

test("chunked diagnostics preserve split UTF-8 characters and enforce the cumulative limit", async () => {
  for (const oversized of [false, true]) {
    const selected = { ...issue, msg: "An issue with a café device" };
    const bytes = new TextEncoder().encode(
      JSON.stringify({ detail: [selected], padding: "é".repeat(oversized ? 40_000 : 100) }),
    );
    let offset = 0;
    let canceled = false;
    const body = new ReadableStream({
      pull(controller) {
        if (offset === bytes.length) {
          controller.close();
          return;
        }
        controller.enqueue(bytes.subarray(offset, offset + 17));
        offset = Math.min(offset + 17, bytes.length);
      },
      cancel() {
        canceled = true;
      },
    });
    const response = new Response(body, { status: 422, headers: { "Content-Type": "application/json" } });
    const error = await rejectedResponse(response);
    assert.deepEqual(error.validationIssues, oversized ? undefined : [selected]);
    assert.equal(canceled, oversized);
    assert.equal(response.body.locked, false);
  }
});

test("unreadable diagnostic bodies keep HTTP errors and release their reader", async () => {
  const body = new ReadableStream({
    pull(controller) {
      controller.error(new Error("synthetic-read-secret"));
    },
  });
  const response = new Response(body, { status: 422, headers: { "Content-Type": "application/json" } });
  const error = await rejectedResponse(response);
  assert.equal(error.validationIssues, undefined);
  assert.doesNotMatch(inspect(error), /synthetic-read-secret/u);
  assert.equal(response.body.locked, false);
});

test("timeout and cancellation stop diagnostic reads and release streams without replay", async () => {
  for (const aborted of [false, true]) {
    let canceled = false;
    const body = new ReadableStream({
      cancel() {
        canceled = true;
      },
    });
    const response = new Response(body, { status: 422, headers: { "Content-Type": "application/json" } });
    const controller = new AbortController();
    const { client, calls } = recordingClient([json({ token }), response]);
    await client.connect();
    const pending = client.updateTopology(
      "one",
      { file: {} },
      { signal: controller.signal, timeoutMs: aborted ? 1000 : 10 },
    );
    const rejected = assert.rejects(pending, expectError(aborted ? "aborted" : "timeout"));
    if (aborted) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      controller.abort(new Error("synthetic-abort-secret"));
    }
    await rejected;
    await Promise.resolve();
    assert.equal(canceled, true);
    assert.equal(response.body.locked, false);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].signal.aborted, true);
  }
});
