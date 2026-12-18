import assert from "node:assert/strict";
import { inspect } from "node:util";
import test from "node:test";
import { ACTClient, ACTError } from "../dist/index.js";
import { apiKey, token, json, recordingClient, expectError } from "./helpers.mjs";

test("tenant origins receive the REST prefix exactly once", async () => {
  for (const baseUrl of [
    "act.example.test",
    "https://act.example.test",
    "https://act.example.test/",
    "HTTPS://ACT.EXAMPLE.TEST/",
    "act.example.test:8443",
  ]) {
    const { client, calls } = recordingClient([json({ token })], { baseUrl });
    await client.connect();
    const expected = baseUrl.includes("8443") ? "https://act.example.test:8443" : "https://act.example.test";
    assert.equal(calls[0].url.href, `${expected}/rest/v1/auth/login`);
    assert.equal(calls[0].redirect, "error");
  }
});

test("plain HTTP is accepted only for loopback tenants", async () => {
  for (const [baseUrl, expected] of [
    ["http://localhost:8443", "http://localhost:8443"],
    ["HTTP://LOCALHOST", "http://localhost"],
    ["http://127.0.0.1:8080/", "http://127.0.0.1:8080"],
    ["http://[::1]:8443", "http://[::1]:8443"],
    ["localhost:8443", "https://localhost:8443"],
  ]) {
    const { client, calls } = recordingClient([json({ token })], { baseUrl });
    await client.connect();
    assert.equal(calls[0].url.href, `${expected}/rest/v1/auth/login`);
  }
  for (const baseUrl of [
    "http://act.example.test",
    "http://127.0.0.2",
    "http://localhost.example.test",
    "http://10.0.0.1",
    "http://user:password@localhost",
  ]) {
    assert.throws(() => new ACTClient({ baseUrl, apiKey }), TypeError);
  }
});

test("unsafe tenant URLs fail without disclosing their values", () => {
  for (const baseUrl of [
    "",
    " ",
    "http://act.example.test",
    "https://user:password@act.example.test",
    "https://@act.example.test",
    "https://act.example.test/rest/v1",
    "https://act.example.test/a/..",
    "https://act.example.test/%2e/",
    "https://act.example.test?key=secret",
    "https://act.example.test?",
    "https://act.example.test#",
    "https://act.example.test\\other",
    "https://act.exa\nmple.test",
    "https://",
  ]) {
    assert.throws(
      () => new ACTClient({ baseUrl, apiKey }),
      (error) => {
        assert.ok(error instanceof TypeError);
        assert.ok(!error.message.includes("password"));
        assert.ok(!error.message.includes("secret"));
        return true;
      },
    );
  }
});

test("API key and timeout validation fail before requests", () => {
  for (const badKey of ["", " ", null, 12]) {
    assert.throws(() => new ACTClient({ baseUrl: "act.example.test", apiKey: badKey }), TypeError);
  }
  for (const timeoutMs of [0, -1, Infinity, NaN, "90", null]) {
    assert.throws(() => new ACTClient({ baseUrl: "act.example.test", apiKey, timeoutMs }), TypeError);
  }
});

test("connect exchanges the API key and returns only usable session metadata", async () => {
  const { client, calls } = recordingClient([
    json({ token, user_name: "owner", expiration: 12345, unknown: "retained only on server" }),
    json({ success: true }),
  ]);
  const session = await client.connect();
  assert.deepEqual(session, { user_name: "owner", expiration: 12345 });
  assert.deepEqual(JSON.parse(calls[0].body), { api_key: apiKey });
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.equal(calls[0].headers["Content-Type"], "application/json");
  assert.equal(calls[0].method, "POST");
  assert.equal(await client.disconnect(), undefined);
  assert.equal(calls[1].url.pathname, "/rest/v1/auth/logout");
  assert.equal(calls[1].headers.Authorization, `Bearer ${token}`);
  assert.equal(calls[1].body, undefined);
  for (const serialized of [JSON.stringify(client), inspect(client), JSON.stringify(session)]) {
    assert.ok(!serialized.includes(apiKey));
    assert.ok(!serialized.includes(token));
  }
});

test("missing or unusable metadata does not invalidate a valid login", async () => {
  for (const [metadata, expected] of [
    [{}, {}],
    [{ user_name: "", expiration: "123" }, {}],
    [{ user_name: " ", expiration: null }, {}],
    [{ user_name: 2, expiration: false }, {}],
    [{ user_name: "owner", expiration: null }, { user_name: "owner" }],
    [{ expiration: 0 }, { expiration: 0 }],
  ]) {
    const { client } = recordingClient([json({ token, ...metadata })]);
    assert.deepEqual(await client.connect(), expected);
  }
  const { client } = recordingClient([new Response(`{"token":"${token}","expiration":1e400}`)]);
  assert.deepEqual(await client.connect(), {});
});

test("invalid login tokens leave no authenticated session", async () => {
  for (const invalid of [undefined, "", " ", 123, null]) {
    const { client, calls } = recordingClient([json({ token: invalid })]);
    await assert.rejects(client.connect(), expectError("response"));
    await assert.rejects(client.disconnect(), expectError("session"));
    assert.equal(calls.length, 1);
  }
});

test("failed reconnect clears the previous token", async () => {
  const { client, calls } = recordingClient([json({ token }), json({ token: null })]);
  await client.connect();
  await assert.rejects(client.connect(), expectError("response"));
  await assert.rejects(client.disconnect(), expectError("session"));
  assert.equal(calls.length, 2);
});

test("HTTP failures identify method, path, and status without bodies or credentials", async () => {
  for (const status of [302, 401, 404, 500, 503]) {
    const { client, calls } = recordingClient([
      json({ token, api_key: apiKey, nested: { password: "synthetic-password" } }, status),
    ]);
    await assert.rejects(client.connect(), (error) => {
      assert.ok(error instanceof ACTError);
      assert.equal(error.code, "http");
      assert.equal(error.status, status);
      assert.equal(error.method, "POST");
      assert.equal(error.path, "/auth/login");
      for (const output of [String(error), error.stack, JSON.stringify(error), inspect(error)]) {
        for (const secret of [apiKey, token, "synthetic-password"]) assert.ok(!output.includes(secret));
      }
      return true;
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].redirect, "error");
  }
});

test("malformed JSON and non-object responses fail explicitly", async () => {
  for (const body of ["{bad json", "null", "[]", '"text"', "123"]) {
    const { client } = recordingClient([new Response(body)]);
    await assert.rejects(client.connect(), expectError("response"));
  }
});

test("all successful status codes and empty response bodies are accepted", async () => {
  const { client } = recordingClient([json({ token }, 201), new Response(null, { status: 204 })]);
  await client.connect();
  assert.equal(await client.disconnect(), undefined);
});

test("transport errors do not expose their causes", async () => {
  const { client } = recordingClient([
    () => {
      throw new Error(`${apiKey} ${token}`);
    },
  ]);
  await assert.rejects(client.connect(), (error) => {
    assert.equal(error.code, "network");
    assert.equal(error.cause, undefined);
    assert.ok(!inspect(error).includes(apiKey));
    assert.ok(!inspect(error).includes(token));
    return true;
  });
});

test("logout clears the token on success, HTTP failure, or transport failure", async () => {
  for (const logout of [
    json({ success: true }),
    json({}, 500),
    () => {
      throw new Error("offline");
    },
  ]) {
    const { client, calls } = recordingClient([json({ token }), logout]);
    await client.connect();
    try {
      await client.disconnect();
    } catch (error) {
      assert.ok(error instanceof ACTError);
    }
    await assert.rejects(client.disconnect(), expectError("session"));
    assert.equal(calls.length, 2);
  }
});

test("disconnect prevents an in-flight login from restoring the session", async () => {
  let finish;
  const { client } = recordingClient([
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  ]);
  const connecting = client.connect();
  await assert.rejects(client.disconnect(), expectError("session"));
  finish(json({ token }));
  await assert.rejects(connecting, expectError("session"));
  await assert.rejects(client.disconnect(), expectError("session"));
});
