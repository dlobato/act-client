import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import { getLabActionAvailability, LabLifecycleError, LAB_STATES as S } from "../dist/index.js";
import { ensureLabRunning } from "../dist/lab-lifecycle.js";
import { apiKey, token, json, recordingClient } from "./helpers.mjs";

const constraints = { expectedUser: "owner", expectedTopologyDefinition: "campus.yaml", pollIntervalMs: 1 };
const lab = (state, fields = {}) => ({
  id: "lab/one",
  user: "owner",
  topology_definition: "campus.yaml",
  state,
  ...fields,
});
const operation = (fields = {}) => ({
  schema_type: "operation_resource",
  id: "op/one",
  status: "Pending",
  is_completed: false,
  ...fields,
});
const done = (fields = {}) => operation({ status: "Completed", is_completed: true, ...fields });
const paths = (calls) => calls.slice(1).map((call) => `${call.method} ${call.url.pathname}`);
const mutations = (calls) => calls.slice(1).filter((call) => call.method !== "GET");
const outcome =
  (code, submissionOutcome = "none") =>
  (error) => {
    assert.ok(error instanceof LabLifecycleError);
    assert.equal(error.code, code);
    assert.equal(error.submissionOutcome, submissionOutcome);
    assert.equal(error.labId, "lab/one");
    assert.equal(error.cause, undefined);
    return true;
  };
async function setup(responses, options) {
  const result = recordingClient([json({ token }), ...responses], options);
  await result.client.connect();
  return result;
}

test("eligibility covers every state and action without requests or coercion", () => {
  const actions = ["deploy", "undeploy", "start", "stop"];
  for (const state of Object.values(S)) {
    for (const [index, action] of actions.entries()) {
      const expected =
        state === S.READY || state === S.DEPLOYMENT_FAILED
          ? ["allowed", "unknown", "blocked", "blocked"]
          : state === S.STOPPED
            ? ["blocked", "allowed", "allowed", "blocked"]
            : state === S.RUNNING
              ? ["blocked", "allowed", "blocked", "allowed"]
              : [S.FAILED, S.NODE_QUOTA_REACHED].includes(state)
                ? actions.map(() => "unknown")
                : actions.map(() => "blocked");
      const result = getLabActionAvailability(state, action);
      assert.equal(result.status, expected[index], `${state}: ${action}`);
      if (result.status !== "allowed") assert.ok(result.reason.length);
    }
  }
  assert.match(getLabActionAvailability(0, "start").reason, /[Dd]eploy/u);
  for (const state of [undefined, null, false, true, "0", "4", "10", "RUNNING", {}, [], NaN, Infinity, -1, 13, 2.5]) {
    for (const action of actions) assert.equal(getLabActionAvailability(state, action).status, "unknown");
  }
  for (const action of ["toString", "__proto__", "restart"]) {
    assert.deepEqual(getLabActionAvailability(S.RUNNING, action), {
      status: "blocked",
      reason: "The lab is already deployed and running.",
    });
  }
  const first = getLabActionAvailability(S.RUNNING, "stop");
  first.status = "blocked";
  assert.equal(getLabActionAvailability(S.RUNNING, "stop").status, "allowed");
});

test("direct lifecycle methods preserve empty, resource, and operation responses with one request", async () => {
  for (const action of ["deploy", "undeploy", "start", "stop"]) {
    for (const response of [undefined, lab(S.RUNNING, { future: true }), operation({ future: true })]) {
      const { client, calls } = await setup([
        response === undefined ? new Response(null, { status: 204 }) : json(response),
      ]);
      assert.deepEqual(await client[`${action}Lab`]("lab/one"), response);
      assert.deepEqual(paths(calls), [`POST /rest/v1/labs/lab%2Fone/${action}`]);
    }
  }
});

test("workflow returns a fresh Running record unchanged without mutation", async () => {
  const record = lab(S.RUNNING, { future: { retained: true } });
  const updates = [];
  const { client, calls } = await setup([json(record)]);
  assert.deepEqual(
    await client.ensureLabRunning("lab/one", { ...constraints, onUpdate: (event) => updates.push(event) }),
    record,
  );
  assert.deepEqual(paths(calls), ["GET /rest/v1/labs/lab%2Fone"]);
  assert.deepEqual(updates, [{ labId: "lab/one", stage: "running", state: S.RUNNING }]);
});

test("workflow rejects invalid targets, constraints, durations, and disconnected sessions before requests", async () => {
  const { client, calls } = await setup([]);
  for (const id of ["", " ", ".", "..", undefined, null, 1]) {
    await assert.rejects(client.ensureLabRunning(id, constraints), TypeError);
  }
  for (const key of ["expectedUser", "expectedTopologyDefinition"]) {
    for (const value of [undefined, null, "", " ", 1]) {
      await assert.rejects(client.ensureLabRunning("lab/one", { ...constraints, [key]: value }), TypeError);
    }
  }
  for (const key of ["waitTimeoutMs", "pollIntervalMs", "timeoutMs"]) {
    for (const value of [0, -1, Infinity, NaN, null, "10"]) {
      await assert.rejects(client.ensureLabRunning("lab/one", { ...constraints, [key]: value }), TypeError);
    }
  }
  assert.equal(calls.length, 1);
  const disconnected = recordingClient([]);
  await assert.rejects(disconnected.client.ensureLabRunning("lab/one", constraints), outcome("session"));
  assert.equal(disconnected.calls.length, 0);
});

test("every observation requires exact ID, owner, and topology including before both writes", async () => {
  for (const field of ["id", "user", "topology_definition"]) {
    for (const value of [undefined, null, "", "another"]) {
      for (const prefix of [
        [],
        [lab(S.READY)],
        [lab(S.STOPPED)],
        [lab(S.READY), lab(S.READY), undefined, lab(S.STOPPED)],
      ]) {
        const responses = prefix.map((record) =>
          record === undefined ? new Response(null, { status: 204 }) : json(record),
        );
        const bad = lab(S.READY, { [field]: value });
        const { client, calls } = await setup([...responses, json(bad)]);
        await assert.rejects(
          client.ensureLabRunning("lab/one", constraints),
          outcome("constraint", prefix.length > 2 ? "accepted" : "none"),
        );
        assert.equal(mutations(calls).length, prefix.length > 2 ? 1 : 0);
      }
    }
  }
  const { client } = await setup([new Response(null, { status: 204 })]);
  await assert.rejects(client.ensureLabRunning("lab/one", constraints), outcome("constraint"));
});

test("captured constraints cannot be replaced by an observer", async () => {
  const { client, calls } = await setup([json(lab(S.READY)), json(lab(S.READY, { user: "other" }))]);
  const options = {
    ...constraints,
    onUpdate: () => {
      options.expectedUser = "other";
    },
  };
  await assert.rejects(client.ensureLabRunning("lab/one", options), outcome("constraint"));
  assert.equal(mutations(calls).length, 0);
});

test("each accepted POST is marked once before polling or observation for every response shape", async () => {
  for (const shape of ["empty", "resource", "operation"]) {
    for (const needsStart of [false, true]) {
      const actions = ["deploy", ...(needsStart ? ["start"] : [])];
      const events = [];
      const updates = [];
      const expectedEvents = [];
      const expectedUpdates = [];
      const expectedPaths = ["GET /rest/v1/labs/lab%2Fone"];
      const responses = [json(lab(S.READY))];
      for (const action of actions) {
        const state = action === "deploy" ? S.READY : S.STOPPED;
        const stage = action === "deploy" ? "deploying" : "starting";
        const progress = { labId: "lab/one", stage, state, action };
        const receipt =
          shape === "empty" ? undefined : shape === "resource" ? lab(S.RUNNING) : operation({ id: `op/${action}` });
        responses.push(json(lab(state)), () => {
          events.push(`POST ${action}`);
          return receipt === undefined ? new Response(null, { status: 204 }) : json(receipt);
        });
        expectedEvents.push(`${stage} ${action}`, `POST ${action}`, `submitted ${action}`);
        expectedPaths.push("GET /rest/v1/labs/lab%2Fone", `POST /rest/v1/labs/lab%2Fone/${action}`);
        expectedUpdates.push(progress, {
          ...progress,
          submitted: true,
          ...(receipt ? { receipt: shape === "resource" ? { id: "lab/one" } : receipt } : {}),
        });
        if (shape === "operation") {
          const completed = done({ id: `op/${action}`, status: "cOmPlEtEd" });
          responses.push(() => {
            events.push(`poll ${action}`);
            return json(completed);
          });
          expectedEvents.push(`poll ${action}`, `waiting ${action}`);
          expectedPaths.push(`GET /rest/v1/operations/op%2F${action}`);
          expectedUpdates.push({ ...progress, stage: "waiting", receipt: completed });
        }
        responses.push(() => {
          events.push(`observe ${action}`);
          return json(lab(needsStart && action === "deploy" ? S.STOPPED : S.RUNNING));
        });
        expectedEvents.push(`observe ${action}`);
        expectedPaths.push("GET /rest/v1/labs/lab%2Fone");
      }
      expectedEvents.push(`running ${actions.at(-1)}`);
      expectedUpdates.push({ labId: "lab/one", stage: "running", state: S.RUNNING, action: actions.at(-1) });
      const { client, calls } = await setup(responses);
      assert.deepEqual(
        await client.ensureLabRunning("lab/one", {
          ...constraints,
          onUpdate: (event) => {
            events.push(`${event.submitted ? "submitted" : event.stage} ${event.action}`);
            updates.push(event);
          },
        }),
        lab(S.RUNNING),
      );
      assert.deepEqual(events, expectedEvents);
      assert.deepEqual(updates, expectedUpdates);
      assert.deepEqual(paths(calls), expectedPaths);
    }
  }
});

test("fresh prewrite state supersedes the initial decision", async () => {
  for (const state of [S.RUNNING, S.STOPPED, S.DEPLOYING, S.FAILED, S.DEPLOYMENT_FAILED]) {
    const responses = [json(lab(S.READY)), json(lab(state))];
    const failed = [S.FAILED, S.DEPLOYMENT_FAILED].includes(state);
    if (state === S.STOPPED) responses.push(json(lab(S.STOPPED)), json(done()));
    if (state !== S.RUNNING && !failed) responses.push(json(lab(S.RUNNING)));
    const { client, calls } = await setup(responses);
    if (failed) await assert.rejects(client.ensureLabRunning("lab/one", constraints), outcome("policy"));
    else await client.ensureLabRunning("lab/one", constraints);
    assert.equal(mutations(calls).length, state === S.STOPPED ? 1 : 0);
    assert.ok(mutations(calls).every((call) => call.url.pathname.endsWith("/start")));
  }
});

test("every transitional state waits and every failure or unknown state refuses mutation", async () => {
  for (const state of [S.PENDING, S.STOPPING, S.DEPLOYING, S.UNDEPLOYING, S.REBOOTING, S.STARTING, S.CONFIGURING]) {
    const { client, calls } = await setup([json(lab(state)), json(lab(S.RUNNING))]);
    await client.ensureLabRunning("lab/one", constraints);
    assert.equal(mutations(calls).length, 0);
  }
  for (const state of [S.FAILED, S.DEPLOYMENT_FAILED, S.NODE_QUOTA_REACHED, undefined, null, "0", 13]) {
    const { client, calls } = await setup([json(lab(state))]);
    await assert.rejects(client.ensureLabRunning("lab/one", constraints), outcome("policy"));
    assert.equal(mutations(calls).length, 0);
  }
});

test("Deployment Failed after accepted work stops without another mutation", async () => {
  for (const initial of [S.READY, S.STOPPED]) {
    for (const receipt of [json(done()), new Response(null, { status: 204 })]) {
      const { client, calls } = await setup([
        json(lab(initial)),
        json(lab(initial)),
        receipt,
        json(lab(S.DEPLOYMENT_FAILED)),
      ]);
      await assert.rejects(client.ensureLabRunning("lab/one", constraints), outcome("policy", "accepted"));
      assert.equal(mutations(calls).length, 1);
      assert.equal(calls.length, 5);
    }
  }
});

test("stale states after acceptance never resubmit either action", async () => {
  const { client, calls } = await setup([
    json(lab(S.READY)),
    json(lab(S.READY)),
    json(done()),
    json(lab(S.READY)),
    json(lab(S.DEPLOYING)),
    json(lab(S.STOPPED)),
    json(lab(S.STOPPED)),
    json(done({ id: "op/two" })),
    json(lab(S.STOPPED)),
    json(lab(S.STARTING)),
    json(lab(S.RUNNING)),
  ]);
  await client.ensureLabRunning("lab/one", constraints);
  assert.equal(mutations(calls).length, 2);
});

test("empty and direct resource responses trigger observation without invented operation IDs", async () => {
  for (const response of [undefined, {}, lab(S.RUNNING)]) {
    const { client, calls } = await setup([
      json(lab(S.STOPPED)),
      json(lab(S.STOPPED)),
      response === undefined ? new Response(null, { status: 204 }) : json(response),
      json(lab(S.STOPPED)),
      json(lab(S.RUNNING)),
    ]);
    await client.ensureLabRunning("lab/one", constraints);
    assert.equal(mutations(calls).length, 1);
    assert.ok(calls.every((call) => !call.url.pathname.includes("/operations/")));
  }
});

test("malformed operation receipts and observations stop without later mutations", async () => {
  const malformed = [
    { id: undefined },
    { id: "" },
    { id: "." },
    { id: ".." },
    { id: 1 },
    { is_completed: undefined },
    { is_completed: "true" },
    { is_completed: 1 },
    { status: "" },
    { status: null },
    { status: {} },
  ];
  for (const fields of malformed) {
    const { client, calls } = await setup([json(lab(S.READY)), json(lab(S.READY)), json(operation(fields))]);
    await assert.rejects(client.ensureLabRunning("lab/one", constraints), outcome("response", "accepted"));
    assert.equal(calls.length, 4);
  }
  for (const response of [undefined, ...malformed.map((fields) => operation(fields)), done({ id: "another" })]) {
    const { client, calls } = await setup([
      json(lab(S.READY)),
      json(lab(S.READY)),
      json(operation()),
      response === undefined ? new Response(null, { status: 204 }) : json(response),
    ]);
    await assert.rejects(client.ensureLabRunning("lab/one", constraints), outcome("response", "accepted"));
    assert.equal(calls.length, 5);
  }
  for (const status of ["Failed", "Canceled", "Unknown"]) {
    const { client } = await setup([json(lab(S.READY)), json(lab(S.READY)), json(operation()), json(done({ status }))]);
    await assert.rejects(client.ensureLabRunning("lab/one", constraints), outcome("operation", "accepted"));
  }
});

test("operation polling stops only after completion and a fresh Running observation", async () => {
  const { client, calls } = await setup([
    json(lab(S.READY)),
    json(lab(S.READY)),
    json(operation()),
    json(operation()),
    json(done()),
    json(lab(S.CONFIGURING)),
    json(lab(S.RUNNING)),
  ]);
  await client.ensureLabRunning("lab/one", constraints);
  assert.equal(calls.filter((call) => call.url.pathname.includes("/operations/")).length, 2);
  assert.equal(mutations(calls).length, 1);
});

test("receipts arrive before waiting and progress excludes raw nested data", async () => {
  const updates = [];
  const sensitive = { result: { password: "synthetic-secret" }, devices: { password: "synthetic-secret" } };
  const { client, calls } = await setup([
    json(lab(S.READY, sensitive)),
    json(lab(S.READY)),
    json(operation(sensitive)),
    () => {
      assert.equal(updates.at(-1).submitted, true);
      assert.equal(updates.at(-1).receipt.id, "op/one");
      return json(done(sensitive));
    },
    json(lab(S.RUNNING, sensitive)),
  ]);
  await client.ensureLabRunning("lab/one", { ...constraints, onUpdate: (event) => updates.push(event) });
  assert.doesNotMatch(JSON.stringify(updates), /synthetic-secret|password|devices|result/u);
  assert.deepEqual(
    updates.filter((event) => event.receipt).map((event) => event.receipt),
    [operation(), done()],
  );
  assert.equal(mutations(calls).length, 1);
  assert.equal(updates.filter((event) => event.submitted).length, 1);
});

test("observer errors stop before submission or after receipt without replay or raw causes", async () => {
  for (const afterReceipt of [false, true]) {
    for (const receipt of [undefined, operation()]) {
      const { client, calls } = await setup([
        json(lab(S.READY)),
        json(lab(S.READY)),
        receipt === undefined ? new Response(null, { status: 204 }) : json(receipt),
      ]);
      await assert.rejects(
        client.ensureLabRunning("lab/one", {
          ...constraints,
          onUpdate: (event) => {
            if (!afterReceipt || event.submitted) throw new Error("synthetic-observer-secret");
          },
        }),
        (error) => {
          outcome("observer", afterReceipt ? "accepted" : "none")(error);
          assert.doesNotMatch(JSON.stringify(error) + String(error), /synthetic-observer-secret/u);
          assert.equal(error.operationId, afterReceipt ? receipt?.id : undefined);
          return true;
        },
      );
      assert.equal(mutations(calls).length, afterReceipt ? 1 : 0);
    }
  }
});

test("lifecycle error constructor remains compatible with existing calls", () => {
  for (const operationId of [undefined, "op/one"]) {
    const error = new LabLifecycleError("http", "lab/one", "deploying", "unknown", operationId);
    outcome("http", "unknown")(error);
    assert.equal(error.operationId, operationId);
    assert.equal(error.status, undefined);
  }
});

test("transport failures preserve HTTP status, sanitized categories, and submission outcomes", async () => {
  const sensitive = { password: "synthetic-response-secret", apiKey, token };
  for (const initial of [S.READY, S.STOPPED]) {
    for (const position of ["read", "post", "operation"]) {
      for (const [failure, code, status] of [
        [
          () => {
            throw new Error(JSON.stringify(sensitive));
          },
          "network",
          undefined,
        ],
        ...[401, 409, 503].map((status) => [json(sensitive, status), "http", status]),
        [new Response(JSON.stringify(sensitive).slice(1)), "response", undefined],
      ]) {
        const prefix =
          position === "read"
            ? []
            : [json(lab(initial)), json(lab(initial)), ...(position === "operation" ? [json(operation())] : [])];
        const { client, calls } = await setup([...prefix, failure]);
        const updates = [];
        await assert.rejects(
          client.ensureLabRunning("lab/one", { ...constraints, onUpdate: (event) => updates.push(event) }),
          (error) => {
            outcome(code, position === "read" ? "none" : position === "post" ? "unknown" : "accepted")(error);
            assert.equal(error.status, status);
            assert.equal(error.operationId, position === "operation" ? "op/one" : undefined);
            assert.equal(
              error.stage,
              position === "read"
                ? "observing"
                : position === "operation"
                  ? "waiting"
                  : initial === S.READY
                    ? "deploying"
                    : "starting",
            );
            const exposed = JSON.stringify(error) + String(error) + error.stack;
            for (const value of Object.values(sensitive)) assert.ok(!exposed.includes(value));
            assert.equal(error.body, undefined);
            assert.equal(error.response, undefined);
            return true;
          },
        );
        assert.equal(calls.length, prefix.length + 2);
        assert.equal(mutations(calls).length, position === "read" ? 0 : 1);
        assert.equal(updates.filter((event) => event.submitted).length, position === "operation" ? 1 : 0);
      }
    }
  }
});

test("cancellation covers preflight, requests, operation waits, and delays without losing receipts", async () => {
  for (const position of ["before", "read", "post", "operation", "delay", "receipt", "acceptance"]) {
    const controller = new AbortController();
    const entered = Promise.withResolvers();
    const blocked = () => {
      entered.resolve();
      return new Promise(() => {});
    };
    const responses =
      position === "read"
        ? [blocked]
        : position === "delay"
          ? [json(lab(S.DEPLOYING))]
          : [
              json(lab(S.READY)),
              json(lab(S.READY)),
              position === "post"
                ? blocked
                : position === "acceptance"
                  ? new Response(null, { status: 204 })
                  : json(operation()),
              blocked,
            ];
    const { client, calls } = await setup(responses);
    if (position === "before") controller.abort("synthetic-secret");
    const updates = [];
    const pending = client.ensureLabRunning("lab/one", {
      ...constraints,
      pollIntervalMs: 10_000,
      signal: controller.signal,
      onUpdate: (event) => {
        updates.push(event);
        if (position === "delay" && event.stage === "waiting") entered.resolve();
        if (["receipt", "acceptance"].includes(position) && event.submitted) controller.abort();
      },
    });
    const rejected = assert.rejects(
      pending,
      outcome(
        "aborted",
        ["operation", "receipt", "acceptance"].includes(position)
          ? "accepted"
          : position === "post"
            ? "unknown"
            : "none",
      ),
    );
    if (!["before", "receipt", "acceptance"].includes(position)) {
      await entered.promise;
      controller.abort();
    }
    await rejected;
    if (position === "receipt") assert.equal(updates.at(-1).receipt.id, "op/one");
    assert.equal(
      updates.filter((event) => event.submitted).length,
      ["operation", "receipt", "acceptance"].includes(position) ? 1 : 0,
    );
    if (position === "acceptance") {
      assert.equal(updates.at(-1).receipt, undefined);
      assert.equal(calls.length, 4);
    }
    assert.ok(mutations(calls).length <= 1);
    assert.deepEqual(getEventListeners(controller.signal, "abort"), []);
  }
});

test("reconnect and disconnect cancel active reads, mutations, operation waits, and delays", async () => {
  for (const replace of ["connect", "disconnect"]) {
    for (const position of ["read", "post", "operation", "delay"]) {
      const entered = Promise.withResolvers();
      const late = Promise.withResolvers();
      const blocked = () => {
        entered.resolve();
        return late.promise;
      };
      const responses =
        position === "read"
          ? [blocked]
          : position === "delay"
            ? [json(lab(S.DEPLOYING))]
            : [
                json(lab(S.READY)),
                json(lab(S.READY)),
                position === "post" ? blocked : json(operation()),
                ...(position === "operation" ? [blocked] : []),
              ];
      const { client, calls } = await setup([...responses, json({ token: "replacement-token" })]);
      const updates = [];
      const rejected = assert.rejects(
        client.ensureLabRunning("lab/one", {
          ...constraints,
          pollIntervalMs: 10_000,
          onUpdate: (event) => {
            updates.push(event);
            if (position === "delay" && event.stage === "waiting") entered.resolve();
          },
        }),
        outcome("session", position === "post" ? "unknown" : position === "operation" ? "accepted" : "none"),
      );
      await entered.promise;
      await client[replace]();
      await rejected;
      late.resolve(json(lab(S.RUNNING)));
      await Promise.resolve();
      assert.equal(updates.filter((event) => event.submitted).length, position === "operation" ? 1 : 0);
      assert.ok(calls.slice(1, -1).every((call) => call.headers.Authorization === `Bearer ${token}`));
      assert.ok(mutations(calls).filter((call) => call.url.pathname.includes("/labs/")).length <= 1);
      assert.ok(calls.at(-1).url.pathname.startsWith("/rest/v1/auth/"));
    }
  }
});

test("one deadline covers reads, writes, operation waits, and delays", async () => {
  for (const position of ["read", "post", "operation", "delay"]) {
    const blocked = () => new Promise(() => {});
    const responses =
      position === "read"
        ? [blocked]
        : position === "delay"
          ? [json(lab(S.DEPLOYING))]
          : [json(lab(S.READY)), json(lab(S.READY)), position === "post" ? blocked : json(operation()), blocked];
    const { client, calls } = await setup(responses);
    const updates = [];
    await assert.rejects(
      client.ensureLabRunning("lab/one", {
        ...constraints,
        waitTimeoutMs: 25,
        pollIntervalMs: 10_000,
        onUpdate: (event) => updates.push(event),
      }),
      outcome("timeout", position === "post" ? "unknown" : position === "operation" ? "accepted" : "none"),
    );
    if (position !== "delay") assert.equal(calls.at(-1).signal.aborted, true);
    assert.equal(updates.filter((event) => event.submitted).length, position === "operation" ? 1 : 0);
  }
});

test("per-request limits and remaining total time cap requests", async (context) => {
  const { client, calls } = await setup([() => new Promise(() => {})]);
  await assert.rejects(
    client.ensureLabRunning("lab/one", { ...constraints, timeoutMs: 5, waitTimeoutMs: 1000 }),
    outcome("timeout"),
  );
  assert.equal(calls.at(-1).signal.aborted, true);
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let now = 0;
  context.mock.method(performance, "now", () => now);
  const entered = Promise.withResolvers();
  const { client: limited, calls: limitedCalls } = await setup([
    () => {
      now = 40;
      return json(lab(S.READY));
    },
    json(lab(S.READY)),
    () => {
      entered.resolve();
      return new Promise(() => {});
    },
  ]);
  const rejected = assert.rejects(
    limited.ensureLabRunning("lab/one", { ...constraints, waitTimeoutMs: 70, timeoutMs: 1000 }),
    outcome("timeout", "unknown"),
  );
  await entered.promise;
  context.mock.timers.tick(29);
  assert.equal(limitedCalls.at(-1).signal.aborted, false);
  context.mock.timers.tick(1);
  await rejected;
  assert.equal(limitedCalls.at(-1).signal.aborted, true);
});

test("default workflow timing and delayed responses cannot start another stage", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const entered = Promise.withResolvers();
  const late = Promise.withResolvers();
  const { client, calls } = await setup(
    [
      () => {
        entered.resolve();
        return late.promise;
      },
    ],
    { timeoutMs: 2_000_000 },
  );
  const rejected = assert.rejects(
    client.ensureLabRunning("lab/one", {
      expectedUser: "owner",
      expectedTopologyDefinition: "campus.yaml",
    }),
    outcome("timeout"),
  );
  await entered.promise;
  context.mock.timers.tick(1_799_999);
  assert.equal(calls[1].signal.aborted, false);
  context.mock.timers.tick(1);
  await rejected;
  late.resolve(json(lab(S.READY)));
  await Promise.resolve();
  assert.equal(calls.length, 2);
});

test("callbacks that exhaust the deadline prevent the prewrite request", async (context) => {
  let now = 0;
  context.mock.method(performance, "now", () => now);
  const { client, calls } = await setup([json(lab(S.READY))]);
  await assert.rejects(
    client.ensureLabRunning("lab/one", {
      ...constraints,
      waitTimeoutMs: 10,
      onUpdate: () => {
        now = 11;
      },
    }),
    outcome("timeout"),
  );
  assert.equal(calls.length, 2);
});

test("successful workflows release their cancellation lifetime", async () => {
  const controller = new AbortController();
  const { client, calls } = await setup([json(lab(S.RUNNING)), json({ token: "replacement" })]);
  await client.ensureLabRunning("lab/one", { ...constraints, signal: controller.signal });
  await client.connect();
  controller.abort();
  assert.equal(calls[1].signal.aborted, false);
  assert.deepEqual(getEventListeners(controller.signal, "abort"), []);
});

test("unexpected workflow failures stop without exposing their cause and release the session", async () => {
  let released = false;
  await assert.rejects(
    ensureLabRunning("lab/one", constraints, 1000, () => ({
      connection: new AbortController(),
      isCurrent: () => true,
      request: async () => {
        throw new Error("synthetic-internal-secret");
      },
      register: () => {},
      release: () => {
        released = true;
      },
    })),
    (error) => {
      outcome("aborted")(error);
      assert.doesNotMatch(String(error), /synthetic-internal-secret/u);
      return true;
    },
  );
  assert.equal(released, true);
});
