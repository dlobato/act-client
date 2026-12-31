import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough, Writable } from "node:stream";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runCLI } from "../dist/cli-command.js";
import { apiKey, token, json } from "./helpers.mjs";

const environment = { ACT_URL: "https://act.example.test", ACT_API_KEY: apiKey };
const login = () => json({ token, user_name: "owner" });
const replies = (result) => [login(), json(result), json({})];
const receipt = { id: "operation-one", schema_type: "operation_resource", status: "Pending", is_completed: false };

async function directory(t) {
  const path = await mkdtemp(join(tmpdir(), "act-cli-test-"));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

async function run(
  t,
  args,
  { env = environment, files = {}, responses = [], tty = false, answer = "yes", unreadable = false, signal } = {},
) {
  const cwd = await directory(t);
  for (const [name, content] of Object.entries(files)) await writeFile(join(cwd, name), content, { mode: 0o600 });
  if (unreadable) await mkdir(join(cwd, ".env"));
  const calls = [];
  const pending = [...responses];
  let out = "";
  let err = "";
  const input = new PassThrough();
  input.isTTY = tty;
  t.after(() => input.destroy());
  const stdout = new Writable({
    write(chunk, encoding, callback) {
      out += chunk.toString();
      callback();
    },
  });
  const stderr = new Writable({
    write(chunk, encoding, callback) {
      err += chunk.toString();
      if (chunk.toString().includes("[y/N]")) {
        assert.equal(calls.length, 0, "Confirmation must precede every API request");
        setImmediate(() => (typeof answer === "function" ? answer() : input.end(answer === null ? "" : answer + "\n")));
      }
      callback();
    },
  });
  stderr.isTTY = tty;
  const status = await runCLI(args, {
    cwd,
    env,
    input,
    stdout,
    stderr,
    ...(signal && { signal }),
    fetch: async (url, init) => {
      const call = { url: new URL(url), ...init };
      calls.push(call);
      assert.ok(pending.length, "Unexpected API request");
      const next = pending.shift();
      return typeof next === "function" ? next(call) : next;
    },
  });
  assert.equal(pending.length, 0, "Expected API requests must complete");
  return { status, out, err, calls, cwd };
}

test("CLI help covers every command without credentials or environment-file reads", async (t) => {
  const commands = [
    [],
    ["labs"],
    ["topologies"],
    ["operations"],
    ...["list", "show", "create", "update", "delete", "deploy", "undeploy", "start", "stop"].map((action) => [
      "labs",
      action,
    ]),
    ["topologies", "list"],
    ["topologies", "show"],
    ["operations", "show"],
  ];
  for (const command of commands) {
    const args = command.length <= 1 ? command : [...command, "--help"];
    const result = await run(t, args, { env: {}, unreadable: true });
    assert.equal(result.status, 0, args.join(" "));
    assert.match(result.out, /Usage: act/u);
    assert.match(result.out, /--env-file/u);
    assert.match(result.out, /--json/u);
    assert.equal(result.err, "");
    assert.equal(result.calls.length, 0);
  }
});

test("CLI rejects invalid commands and arguments before requests or file reads", async (t) => {
  const cases = [
    ["unknown"],
    ["labs", "unknown"],
    ["labs", "list", "extra"],
    ["labs", "list", "--yes"],
    ["labs", "show", "one", "--all"],
    ["topologies", "list", "--state", "ready"],
    ["labs", "list", "--state", "0"],
    ["labs", "list", "--state", "unknown"],
    ["labs", "show"],
    ["labs", "show", ""],
    ["labs", "show", "."],
    ["labs", "show", ".."],
    ["labs", "create"],
    ["labs", "create", "--name", "one"],
    ["labs", "create", "--name", " ", "--topology", "campus.yaml"],
    ["labs", "create", "--name", "one", "--topology", ""],
    ["labs", "update", "one"],
    ["labs", "update", "one", "--name", ""],
    ["labs", "list", "--api-key", "synthetic-argument-secret"],
  ];
  for (const args of cases) {
    const result = await run(t, args, { env: {}, unreadable: true });
    assert.equal(result.status, 2, args.join(" "));
    assert.equal(result.out, "");
    assert.equal(result.calls.length, 0);
    assert.doesNotMatch(result.err, /environment file|synthetic-argument-secret/u);
  }
});

test("CLI lists current-user labs with state zero and preserves name filters", async (t) => {
  const record = { id: "lab-one", name: "campus", state: 0, devices: null, password: "synthetic-secret" };
  const result = await run(t, ["--json", "labs", "list", "--state", "ReAdY", "--name", "campus & branch"], {
    responses: replies({ result: [record], total: 1 }),
  });
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.out), [{ id: "lab-one", name: "campus", state: 0 }]);
  assert.equal(result.calls[1].url.searchParams.get("state"), "0");
  assert.equal(result.calls[1].url.searchParams.get("user"), "owner");
  assert.equal(result.calls[1].url.searchParams.get("name"), "campus & branch");
  assert.equal(result.calls[2].url.pathname, "/rest/v1/auth/logout");
  assert.equal(result.err, "");
});

test("CLI supports default and tenant-wide lists for both resource kinds", async (t) => {
  for (const group of ["labs", "topologies"]) {
    const ownerField = group === "labs" ? "user" : "created_by";
    const owned = await run(t, [group, "list", "--json"], { responses: replies({ result: [] }) });
    assert.equal(owned.status, 0);
    assert.equal(owned.out, "[]\n");
    assert.equal(owned.calls[1].url.searchParams.get(ownerField), "owner");
    const all = await run(t, [group, "list", "--all", "--name", "campus", "--json"], {
      responses: [json({ token }), json({ result: [] }), json({})],
    });
    assert.equal(all.status, 0);
    assert.equal(all.calls[1].url.searchParams.has(ownerField), false);
    assert.equal(all.calls[1].url.searchParams.get("name"), "campus");
    const missing = await run(t, [group, "list"], { responses: [json({ token }), json({})] });
    assert.equal(missing.status, 1);
    assert.equal(missing.calls.length, 2);
    assert.match(missing.err, /user name/u);
  }
});

test("CLI loads a default environment file with native quotes and comments", async (t) => {
  const previous = process.env.ACT_CLI_TEST_SENTINEL;
  const tls = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  const result = await run(t, ["labs", "list", "--json"], {
    env: {},
    files: {
      ".env":
        'ACT_URL="https://file.example.test" # tenant\nACT_API_KEY="synthetic file key # quoted"\nACT_CLI_TEST_SENTINEL=do-not-load\nNODE_TLS_REJECT_UNAUTHORIZED=0\n',
    },
    responses: replies({ result: [] }),
  });
  assert.equal(result.status, 0);
  assert.equal(result.calls[0].url.origin, "https://file.example.test");
  assert.deepEqual(JSON.parse(result.calls[0].body), { api_key: "synthetic file key # quoted" });
  assert.equal(process.env.ACT_CLI_TEST_SENTINEL, previous);
  assert.equal(process.env.NODE_TLS_REJECT_UNAUTHORIZED, tls);
  assert.doesNotMatch(result.out + result.err, /synthetic file key|do-not-load/u);
});

test("CLI selects one explicit file and accepts global flags after the subcommand", async (t) => {
  const result = await run(t, ["labs", "list", "--env-file", ".env.lab", "--json"], {
    env: {},
    files: {
      ".env": "ACT_URL=https://default.example.test\nACT_API_KEY=synthetic-default-key\n",
      ".env.lab": "ACT_URL=https://selected.example.test\nACT_API_KEY=synthetic-selected-key\n",
    },
    responses: replies({ result: [] }),
  });
  assert.equal(result.status, 0);
  assert.equal(result.calls[0].url.origin, "https://selected.example.test");
  assert.deepEqual(JSON.parse(result.calls[0].body), { api_key: "synthetic-selected-key" });
  const missingKey = await run(t, ["--env-file", ".env.lab", "labs", "list"], {
    env: {},
    files: {
      ".env": "ACT_API_KEY=synthetic-default-key\n",
      ".env.lab": "ACT_URL=https://selected.example.test\n",
    },
  });
  assert.equal(missingKey.status, 2);
  assert.match(missingKey.err, /ACT_API_KEY/u);
});

test("CLI applies environment precedence independently and rejects empty overrides", async (t) => {
  const files = { ".env": "ACT_URL=https://file.example.test\nACT_API_KEY=synthetic-file-key\n" };
  for (const [env, ...flags] of [
    [{ ACT_URL: environment.ACT_URL }],
    [{ ACT_API_KEY: apiKey }, "--env-file", ".env"],
    [environment],
  ]) {
    const args = [...flags, "labs", "list", "--json"];
    const result = await run(t, args, { env, files, responses: replies({ result: [] }) });
    assert.equal(result.status, 0);
    assert.equal(result.calls[0].url.origin, env.ACT_URL ?? "https://file.example.test");
    assert.equal(JSON.parse(result.calls[0].body).api_key, env.ACT_API_KEY ?? "synthetic-file-key");
  }
  for (const variable of ["ACT_URL", "ACT_API_KEY"]) {
    for (const value of ["", "   "]) {
      const result = await run(t, ["labs", "list"], { env: { ...environment, [variable]: value }, files });
      assert.equal(result.status, 2);
      assert.match(result.err, new RegExp(variable, "u"));
    }
  }
});

test("CLI never sends an environment key to a URL from the default environment file", async (t) => {
  for (const file of [
    "ACT_URL=https://file.example.test\n",
    "ACT_URL=https://file.example.test\nACT_API_KEY=synthetic-file-key\n",
  ]) {
    const result = await run(t, ["labs", "list"], { env: { ACT_API_KEY: apiKey }, files: { ".env": file } });
    assert.equal(result.status, 2);
    assert.equal(result.calls.length, 0);
    assert.match(result.err, /--env-file/u);
    assert.doesNotMatch(result.out + result.err, /synthetic|file\.example/u);
  }
});

test("CLI rejects file and credential errors without leaking values", async (t) => {
  const cases = [
    { args: ["--env-file", "missing.env", "labs", "list"] },
    { unreadable: true },
    { env: {} },
    { env: { ACT_URL: environment.ACT_URL } },
    { env: { ...environment, ACT_URL: "https://synthetic-user:synthetic-password@act.example.test" } },
    { env: { ...environment, ACT_URL: "http://act.example.test" } },
  ];
  for (const { args = ["labs", "list"], ...options } of cases) {
    const result = await run(t, args, options);
    assert.equal(result.status, 2);
    assert.equal(result.calls.length, 0);
    assert.doesNotMatch(result.out + result.err, /synthetic-user|synthetic-password|synthetic-api-key|\bat \w+ \(/u);
  }
});

test("CLI details preserve encoded IDs and select typed fields", async (t) => {
  const cases = [
    [
      "labs",
      { id: "a/b", name: "lab", state: "wrong-type", description: { password: "synthetic-password" }, devices: {} },
      { id: "a/b", name: "lab" },
    ],
    [
      "topologies",
      {
        id: "a/b",
        name: "campus",
        topology_pathname: "campus.yaml",
        device_count: 0,
        topology: { password: "synthetic-password" },
      },
      { id: "a/b", name: "campus", topology_pathname: "campus.yaml", device_count: 0 },
    ],
    [
      "operations",
      { id: "a/b", is_completed: true, status: "Failed", result: { password: "synthetic-password" } },
      { id: "a/b", status: "Failed", is_completed: true },
    ],
  ];
  for (const [group, record, selected] of cases) {
    const result = await run(t, [group, "show", "a/b", "--json"], { responses: replies(record) });
    assert.equal(result.status, 0);
    assert.deepEqual(JSON.parse(result.out), selected);
    assert.equal(result.calls[1].url.pathname, `/rest/v1/${group}/a%2Fb`);
    assert.equal(result.calls.length, 3);
    assert.doesNotMatch(result.out + result.err, /synthetic-password/u);
  }
});

test("CLI creates and updates labs with filenames and empty descriptions", async (t) => {
  const cases = [
    [
      ["create", "--name", "cli-test", "--topology", "campus.yaml"],
      "POST",
      { name: "cli-test", topology_definition: "campus.yaml", description: "" },
    ],
    [
      ["create", "--name", "cli-test", "--topology", "campus.yaml", "--description", "test lab"],
      "POST",
      { name: "cli-test", topology_definition: "campus.yaml", description: "test lab" },
    ],
    [["update", "lab-one", "--description", ""], "PATCH", { description: "" }],
    [
      ["update", "lab-one", "--name", "new", "--description", "details"],
      "PATCH",
      { name: "new", description: "details" },
    ],
  ];
  for (const [args, method, body] of cases) {
    const result = await run(t, ["labs", ...args, "--yes", "--json"], { responses: replies(receipt) });
    assert.equal(result.status, 0);
    assert.equal(result.calls[1].method, method);
    assert.deepEqual(JSON.parse(result.calls[1].body), body);
    assert.deepEqual(JSON.parse(result.out), receipt);
    assert.equal(result.calls.length, 3);
  }
});

test("CLI sends each lifecycle action once without polling", async (t) => {
  for (const action of ["delete", "deploy", "undeploy", "start", "stop"]) {
    const result = await run(t, ["labs", action, "a/b", "--yes", "--json"], { responses: replies(receipt) });
    assert.equal(result.status, 0);
    assert.equal(result.calls[1].method, action === "delete" ? "DELETE" : "POST");
    assert.equal(result.calls[1].url.pathname, `/rest/v1/labs/a%2Fb${action === "delete" ? "" : `/${action}`}`);
    assert.deepEqual(JSON.parse(result.out), receipt);
    assert.equal(result.calls.length, 3);
    assert.equal(result.err, "");
  }
});

test("CLI requires confirmation and refuses noninteractive actions, negative answers, and EOF", async (t) => {
  const mutations = [
    ["create", "--name", "cli-test", "--topology", "campus.yaml"],
    ["update", "lab-one", "--description", ""],
    ...["delete", "deploy", "undeploy", "start", "stop"].map((action) => [action, "lab-one"]),
  ];
  for (const args of mutations) {
    const result = await run(t, ["labs", ...args]);
    assert.equal(result.status, 2);
    assert.equal(result.calls.length, 0);
    assert.match(result.err, /--yes/u);
  }
  for (const answer of ["n", "", "yesterday", null]) {
    const result = await run(t, ["labs", "delete", "lab-one"], { tty: true, answer });
    assert.equal(result.status, 1);
    assert.equal(result.calls.length, 0);
    assert.match(result.err, /delete lab lab-one\? \[y\/N\]/u);
  }
  for (const answer of ["y", " YES "]) {
    const result = await run(t, ["labs", "create", "--name", "cli-test", "--topology", "campus.yaml", "--json"], {
      tty: true,
      answer,
      responses: replies(receipt),
    });
    assert.equal(result.status, 0);
    assert.match(result.err, /create lab cli-test from campus.yaml/u);
    assert.deepEqual(JSON.parse(result.out), receipt);
  }
});

test("CLI formats text, escapes terminal controls, and handles empty responses", async (t) => {
  const topology = {
    id: "topology-one",
    name: "campus\n\u001b[31m",
    topology_pathname: "campus.yaml",
    device_count: 0,
    topology: { password: "synthetic-password" },
  };
  const list = await run(t, ["topologies", "list"], { responses: replies({ result: [topology], total: 1 }) });
  assert.equal(list.status, 0);
  assert.match(list.out, /topology_pathname/u);
  assert.match(list.out, /campus\\u000a\\u001b\[31m/u);
  assert.match(list.out, /campus.yaml/u);
  assert.equal(list.out.includes("\u001b"), false);
  assert.doesNotMatch(list.out, /synthetic-password/u);
  const detail = await run(t, ["topologies", "show", "one"], { responses: replies(topology) });
  assert.match(detail.out, /topology_pathname: campus.yaml/u);
  assert.equal(detail.out.includes("\u001b"), false);
  assert.doesNotMatch(detail.out, /synthetic-password/u);
  const empty = await run(t, ["labs", "list"], { responses: replies({ result: [] }) });
  assert.equal(empty.out, "No matching resources.\n");
  for (const useJSON of [false, true]) {
    const result = await run(t, ["labs", "delete", "one", "--yes", ...(useJSON ? ["--json"] : [])], {
      responses: [login(), new Response(null, { status: 204 }), json({})],
    });
    assert.equal(result.status, 0);
    assert.equal(result.out, useJSON ? "null\n" : "ACT accepted the request.\n");
  }
});

test("CLI sanitizes failures, logs out after failure, and retains receipts on logout failure", async (t) => {
  const failed = await run(t, ["labs", "deploy", "lab-one", "--yes"], {
    responses: [login(), json({ password: "synthetic-response-secret" }, 503), json({})],
  });
  assert.equal(failed.status, 1);
  assert.equal(failed.out, "");
  assert.equal(failed.calls.length, 3);
  assert.match(failed.err, /http 503/u);
  assert.doesNotMatch(failed.err, /synthetic|\bat \w+ \(/u);
  const cleanup = await run(t, ["labs", "deploy", "lab-one", "--yes", "--json"], {
    responses: [login(), json(receipt), json({ password: "synthetic-response-secret" }, 503)],
  });
  assert.equal(cleanup.status, 1);
  assert.deepEqual(JSON.parse(cleanup.out), receipt);
  assert.match(cleanup.err, /Logout failed/u);
  assert.equal(cleanup.calls.length, 3);
  const auth = await run(t, ["labs", "list"], { responses: [json({ password: "synthetic-response-secret" }, 401)] });
  assert.equal(auth.status, 1);
  assert.equal(auth.calls.length, 1);
  assert.doesNotMatch(auth.err, /synthetic/u);
});

test("CLI works through a symlink and library imports do not load environment files", async (t) => {
  const cwd = await directory(t);
  await writeFile(join(cwd, ".env"), "ACT_API_KEY=synthetic-import-secret\nACT_URL=https://act.example.test\n", {
    mode: 0o600,
  });
  const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const linked = join(cwd, "act.js");
  await symlink(cli, linked);
  const help = spawnSync(process.execPath, [linked, "labs", "create", "--help"], {
    cwd,
    env: {},
    encoding: "utf8",
    timeout: 5000,
  });
  assert.equal(help.error, undefined);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--topology/u);
  assert.equal(help.stderr, "");
  const entry = new URL("../dist/index.js", import.meta.url).href;
  const imported = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `const entry = await import(${JSON.stringify(entry)}); if (process.env.ACT_API_KEY || entry.runCLI) process.exitCode = 1;`,
    ],
    { cwd, env: {}, encoding: "utf8", timeout: 5000 },
  );
  assert.equal(imported.error, undefined);
  assert.equal(imported.status, 0);
  assert.equal(imported.stdout + imported.stderr, "");
  const invalid = spawnSync(process.execPath, [cli, "labs", "show"], { cwd, env: {}, encoding: "utf8", timeout: 5000 });
  assert.equal(invalid.error, undefined);
  assert.equal(invalid.status, 2);
  assert.doesNotMatch(invalid.stdout + invalid.stderr, /synthetic-import-secret/u);
});

test("CLI topology mutations require authorization and preserve selected receipts", async (t) => {
  const args = ["topologies", "create", "--name", "ci", "--file", "topology.json"];
  const files = { "topology.json": JSON.stringify({ nodes: [], password: "synthetic-document-secret" }) };
  const created = await run(t, [...args, "--yes", "--json"], { files, responses: replies(receipt) });
  assert.equal(created.status, 0);
  assert.equal(created.calls[1].url.pathname, "/rest/v1/topologies");
  assert.deepEqual(JSON.parse(created.calls[1].body), {
    name: "ci",
    description: "",
    file: JSON.parse(files["topology.json"]),
  });
  assert.deepEqual(JSON.parse(created.out), receipt);
  assert.doesNotMatch(created.out + created.err, /synthetic-document-secret/u);
  for (const command of [args, ["topologies", "delete", "one"]]) {
    const denied = await run(t, command, { files });
    assert.equal(denied.status, 2);
    assert.equal(denied.calls.length, 0);
  }
  const deleted = await run(t, ["topologies", "delete", "a/b", "--yes", "--json"], { responses: replies(receipt) });
  assert.equal(deleted.status, 0);
  assert.equal(deleted.calls[1].method, "DELETE");
  assert.equal(deleted.calls[1].url.pathname, "/rest/v1/topologies/a%2Fb");
  const confirmed = await run(t, args, { files, tty: true, responses: replies(receipt) });
  assert.equal(confirmed.status, 0);
  assert.match(confirmed.err, /create topology ci from topology.json/u);
});

test("CLI rejects topology file failures before login without exposing contents", async (t) => {
  for (const content of [undefined, "{synthetic-document-secret", "null", "[]", '"synthetic-document-secret"']) {
    const result = await run(t, ["topologies", "create", "--name", "ci", "--file", "bad.json", "--yes"], {
      files: content === undefined ? {} : { "bad.json": content },
    });
    assert.equal(result.status, 2);
    assert.equal(result.calls.length, 0);
    assert.doesNotMatch(result.out + result.err, /synthetic-document-secret/u);
  }
});

test("CLI waits print selected final resource IDs and fail unsuccessful operations", async (t) => {
  for (const status of ["Completed", "completed", "Failed", "Cancelled"]) {
    const final = {
      ...receipt,
      is_completed: true,
      status,
      result: { id: "lab-one", password: "synthetic-result-secret" },
    };
    const result = await run(t, ["operations", "wait", "one", "--interval", "0.001", "--json"], {
      responses: [login(), json(receipt), json(final), json({})],
    });
    assert.equal(result.status, status.toLowerCase() === "completed" ? 0 : 1);
    assert.deepEqual(JSON.parse(result.out), { ...receipt, is_completed: true, status, result_id: "lab-one" });
    assert.doesNotMatch(result.out + result.err, /synthetic-result-secret/u);
  }
  const timed = await run(t, ["operations", "wait", "one", "--timeout", "0.005"], {
    responses: [login(), () => new Promise(() => {}), json({})],
  });
  assert.equal(timed.status, 1);
  assert.match(timed.err, /timeout/u);
});

test("CLI validates wait flags before login", async (t) => {
  for (const flag of ["--timeout", "--interval"]) {
    for (const value of ["0", "-1", "Infinity", "nope", "1e309"]) {
      const result = await run(t, ["operations", "wait", "one", flag, value], { env: {}, unreadable: true });
      assert.equal(result.status, 2);
      assert.equal(result.calls.length, 0);
    }
  }
});

test("CLI device reads select all groups without authorization or nested credentials", async (t) => {
  const record = {
    devices: {
      veos: [{ hostname: "leaf-one", internal_ip: "192.0.2.1", password: "synthetic-device-secret" }],
      other: [{ hostname: "host-one", internal_ip: "2001:db8::1" }],
    },
  };
  const result = await run(t, ["labs", "devices", "lab-one", "--json"], { responses: replies(record) });
  assert.equal(result.status, 0);
  assert.equal(result.calls[1].method, "GET");
  assert.deepEqual(JSON.parse(result.out), [
    { hostname: "leaf-one", internal_ip: "192.0.2.1" },
    { hostname: "host-one", internal_ip: "2001:db8::1" },
  ]);
  assert.doesNotMatch(result.out + result.err, /synthetic-device-secret|\[y\/N\]/u);
  const text = await run(t, ["labs", "devices", "lab-one"], { responses: replies(record) });
  assert.equal(text.status, 0);
  assert.match(text.out, /hostname\s+internal_ip/u);
  const empty = await run(t, ["labs", "devices", "lab-one", "--json"], { responses: replies({ devices: {} }) });
  assert.equal(empty.out, "[]\n");
  for (const devices of [
    null,
    [],
    { veos: null },
    { veos: [null] },
    { veos: [{ hostname: "one", internal_ip: "" }] },
  ]) {
    const bad = await run(t, ["labs", "devices", "lab-one", "--json"], { responses: replies({ devices }) });
    assert.equal(bad.status, 1);
    assert.equal(bad.out, "");
  }
});

test("CLI finishes and logs out when the output reader closes early", async (t) => {
  const paths = [];
  let child;
  const server = createServer(async (request, response) => {
    paths.push(request.url);
    if (request.url.endsWith("/deploy")) {
      child.stdout.destroy();
      await once(child.stdout, "close");
    }
    response.end(JSON.stringify(request.url.endsWith("/login") ? { token } : receipt));
  });
  t.after(() => server.close());
  await once(server.listen(0, "127.0.0.1"), "listening");
  child = spawn(
    process.execPath,
    [fileURLToPath(new URL("../dist/cli.js", import.meta.url)), "labs", "deploy", "lab-one", "--yes"],
    {
      cwd: await directory(t),
      env: { ACT_URL: `http://127.0.0.1:${server.address().port}`, ACT_API_KEY: apiKey },
      timeout: 5000,
    },
  );
  let err = "";
  child.stderr.on("data", (chunk) => (err += chunk));
  const [status] = await once(child, "close");
  assert.equal(err, "");
  assert.equal(status, 0);
  assert.deepEqual(paths, ["/rest/v1/auth/login", "/rest/v1/labs/lab-one/deploy", "/rest/v1/auth/logout"]);
});

test("CLI interruption cancels every command and still logs out", async (t) => {
  const files = { "topology.json": "{}" };
  for (const args of [
    ["labs", "list"],
    ["labs", "show", "one"],
    ["labs", "devices", "one"],
    ["labs", "create", "--name", "lab", "--topology", "campus.yaml", "--yes"],
    ["labs", "update", "one", "--name", "lab", "--yes"],
    ...["delete", "deploy", "undeploy", "start", "stop"].map((action) => ["labs", action, "one", "--yes"]),
    ["topologies", "list"],
    ["topologies", "show", "one"],
    ["topologies", "create", "--name", "campus", "--file", "topology.json", "--yes"],
    ["topologies", "delete", "one", "--yes"],
    ["operations", "show", "one"],
    ["operations", "wait", "one"],
  ]) {
    const controller = new AbortController();
    const hang = () => {
      controller.abort();
      return new Promise(() => {});
    };
    const responses = [login(), hang, json({})];
    const result = await run(t, args, { files, responses, signal: controller.signal });
    assert.equal(result.status, 1, args.join(" "));
    assert.equal(result.out, "");
    assert.match(result.err, /aborted/u);
    assert.equal(result.calls[2].url.pathname, "/rest/v1/auth/logout");
  }
});

test("CLI interruption at a confirmation prompt sends no request", async (t) => {
  const controller = new AbortController();
  const result = await run(t, ["labs", "delete", "one"], {
    tty: true,
    answer: () => controller.abort(),
    signal: controller.signal,
  });
  assert.equal(result.status, 1);
  assert.equal(result.calls.length, 0);
});

test("Ctrl-C during an operation wait logs out and ends by the signal", async (t) => {
  const paths = [];
  let child;
  const server = createServer((request, response) => {
    paths.push(request.url);
    response.end(JSON.stringify(request.url.endsWith("/login") ? { token } : receipt));
    if (request.url.endsWith("/operations/one")) response.once("close", () => child.kill("SIGINT"));
  });
  t.after(() => server.close());
  await once(server.listen(0, "127.0.0.1"), "listening");
  child = spawn(
    process.execPath,
    [fileURLToPath(new URL("../dist/cli.js", import.meta.url)), "operations", "wait", "one"],
    {
      cwd: await directory(t),
      env: { ACT_URL: `http://127.0.0.1:${server.address().port}`, ACT_API_KEY: apiKey },
      timeout: 5000,
    },
  );
  const [, signal] = await once(child, "close");
  assert.equal(signal, "SIGINT");
  assert.deepEqual(paths, ["/rest/v1/auth/login", "/rest/v1/operations/one", "/rest/v1/auth/logout"]);
});
