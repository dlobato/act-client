import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access, copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assertCompiles, consumerSource } from "./public-api-consumer.mjs";

for (const source of ["archive", "Git"]) {
  test(`the installed ${source} supplies runtime exports, declarations, and CLI without exposing internal modules`, async () => {
    const cwd = await mkdtemp(join(tmpdir(), "act-client-consumer-"));
    const root = fileURLToPath(new URL("../", import.meta.url));
    const npm = process.platform === "win32" ? "npm.cmd" : "npm";
    const run = (command, args, directory = cwd) =>
      execFileSync(command, args, {
        cwd: directory,
        encoding: "utf8",
        timeout: 60_000,
        env: { ...process.env, HUSKY: "0" },
      });
    try {
      let dependency;
      if (source === "Git") {
        const repository = join(cwd, "repository");
        await mkdir(repository);
        for (const path of [
          "package.json",
          "package-lock.json",
          "tsconfig.json",
          "src",
          "README.md",
          "LICENSE",
          ".gitignore",
        ]) {
          await cp(join(root, path), join(repository, path), { recursive: true });
        }
        for (const path of ["dist", "node_modules"]) {
          await assert.rejects(access(join(repository, path)), { code: "ENOENT" });
        }
        run("git", ["init", "--initial-branch=main"], repository);
        run("git", ["add", "."], repository);
        run(
          "git",
          [
            "-c",
            "user.name=Package Test",
            "-c",
            "user.email=package@example.test",
            "-c",
            "commit.gpgsign=false",
            "-c",
            "core.hooksPath=/dev/null",
            "commit",
            "-m",
            "Package test snapshot",
          ],
          repository,
        );
        dependency = `git+${pathToFileURL(repository).href}#main`;
      } else {
        const packed = run(npm, ["pack", "--json", "--pack-destination", cwd], root);
        // npm 10 can prepend lifecycle output to JSON.
        const [archive] = JSON.parse(packed.slice(packed.indexOf("[\n")));
        assert.ok(archive.files.some(({ path }) => path === "dist/index.d.ts"));
        for (const { path } of archive.files) {
          assert.ok(
            ["LICENSE", "README.md", "package.json"].includes(path) || /^dist\/[^/]+\.(?:js|d\.ts)$/u.test(path),
            `Unexpected package file: ${path}`,
          );
        }
        dependency = join(cwd, archive.filename);
      }
      await writeFile(join(cwd, "package.json"), JSON.stringify({ private: true, type: "module" }));
      // Use the lockfile's dependency resolution so the offline install needs only cached tarballs.
      await copyFile(join(root, "package-lock.json"), join(cwd, "package-lock.json"));
      run(npm, [
        "install",
        dependency,
        "--offline",
        ...(source === "archive" ? ["--ignore-scripts"] : []),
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
      assert.equal(typeof client.updateTopology, "function");
      assert.equal(api.getTopologyValidationFailure({}), undefined);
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
}

// checks.yml lists the steps of `npm run check` one by one so CI names the failing check.
test("the CI workflow runs every step of npm run check, in order", async () => {
  const root = new URL("../", import.meta.url);
  const { scripts } = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
  const workflow = await readFile(new URL(".github/workflows/checks.yml", root), "utf8");
  const ciSteps = [...workflow.matchAll(/^\s+(?:- )?run: (npm (?:run [\w:]+|test))\s*$/gmu)].map((match) => match[1]);
  assert.deepEqual(ciSteps, scripts.check.split(" && "));
});

test("only the release job without dependencies or source code receives the npm identity", async () => {
  const workflow = await readFile(new URL("../.github/workflows/publish.yml", import.meta.url), "utf8");
  const [build, publish] = workflow.split("\n  publish:\n");
  assert.match(build, /npm ci/u);
  assert.doesNotMatch(build, /id-token/u);
  assert.match(publish, /id-token: write/u);
  assert.doesNotMatch(publish, /npm ci|npm run|actions\/checkout/u);
});
