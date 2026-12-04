import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { assertCompiles, consumerSource } from "./public-api-consumer.mjs";

test("the installed archive supplies runtime exports, declarations, and CLI without exposing internal modules", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "act-client-consumer-"));
  const root = fileURLToPath(new URL("../", import.meta.url));
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const run = (command, args, directory = cwd) =>
    execFileSync(command, args, { cwd: directory, encoding: "utf8", timeout: 60_000 });
  try {
    const packed = run(npm, ["pack", "--ignore-scripts", "--json", "--pack-destination", cwd], root);
    // npm 10 can prepend prepare output even with --ignore-scripts.
    const [archive] = JSON.parse(packed.slice(packed.indexOf("[\n")));
    assert.ok(archive.files.some(({ path }) => path === "dist/index.d.ts"));
    for (const { path } of archive.files) {
      assert.ok(
        ["LICENSE", "README.md", "package.json"].includes(path) || /^dist\/[^/]+\.(?:js|d\.ts)$/u.test(path),
        `Unexpected package file: ${path}`,
      );
    }
    await writeFile(join(cwd, "package.json"), JSON.stringify({ private: true, type: "module" }));
    // Use the lockfile's dependency resolution so the offline install needs only cached tarballs.
    await copyFile(join(root, "package-lock.json"), join(cwd, "package-lock.json"));
    run(npm, [
      "install",
      join(cwd, archive.filename),
      "--offline",
      "--ignore-scripts",
      "--omit=dev",
      "--no-audit",
      "--no-fund",
    ]);
    const fileName = join(cwd, "consumer.mts");
    await writeFile(fileName, consumerSource);
    assertCompiles(fileName);
    const output = run(process.execPath, [
      "--input-type=module",
      "-e",
      `
      import assert from "node:assert/strict";
      import * as api from "@dlobato/act-client";
      assert.deepEqual(Object.keys(api).sort(), ["ACTClient", "ACTError", "LAB_STATES", "LabLifecycleError", "getLabActionAvailability", "getTopologyValidationFailure"]);
      const client = new api.ACTClient({ baseUrl: "https://act.example.test", apiKey: "synthetic-key" });
      await assert.rejects(client.getLab("lab"), api.ACTError);
      for (const path of ["@dlobato/act-client/dist/index.js", "@dlobato/act-client/request"]) {
        await assert.rejects(import(path), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
      }
    `,
    ]);
    assert.equal(output, "");
    const help = run(join(cwd, "node_modules", ".bin", "act"), ["--help"]);
    assert.match(help, /Usage: act/u);
    assert.match(help, /labs/u);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
