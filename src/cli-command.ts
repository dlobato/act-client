import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import type { Readable, Writable } from "node:stream";
import { parseEnv } from "node:util";
import { Command, CommanderError, InvalidArgumentError, Option } from "commander";
import { ACTClient } from "./client.js";
import { ACTError } from "./errors.js";
import { LAB_STATES } from "./lab-policy.js";
import type { ACTRecord } from "./types.js";

interface CLIOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  fetch?: typeof globalThis.fetch;
  input?: Readable & { isTTY?: boolean };
  stdout?: Writable;
  stderr?: Writable & { isTTY?: boolean };
}

interface Flags {
  envFile?: string;
  json?: boolean;
  all?: boolean;
  name?: string;
  state?: number;
  topology?: string;
  description?: string;
  yes?: boolean;
  file?: string;
  timeout?: number;
  interval?: number;
}

class CLIError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type Scalar = string | number | boolean;
type DisplayRecord = Record<string, Scalar>;

const fieldTypes = {
  id: "string",
  name: "string",
  description: "string",
  state: "number",
  user: "string",
  topology_definition: "string",
  created_by: "string",
  topology_pathname: "string",
  diagram_pathname: "string",
  device_count: "number",
  schema_type: "string",
  status: "string",
  is_completed: "boolean",
  result_id: "string",
  hostname: "string",
  internal_ip: "string",
} as const;
type Field = keyof typeof fieldTypes;
const labFields: Field[] = ["id", "name", "description", "state", "user", "topology_definition"];
const topologyFields: Field[] = ["id", "name", "created_by", "topology_pathname", "diagram_pathname", "device_count"];
const operationFields: Field[] = ["id", "schema_type", "status", "is_completed"];
const mutations = new Set([
  "labs create",
  "labs update",
  "labs delete",
  "labs deploy",
  "labs undeploy",
  "labs start",
  "labs stop",
  "topologies create",
  "topologies delete",
]);

function isRecord(value: unknown): value is ACTRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function devices(lab: ACTRecord | undefined): ACTRecord[] {
  if (!isRecord(lab?.devices)) throw new CLIError("ACT did not return usable device addresses.", 1);
  const rows: ACTRecord[] = [];
  for (const group of Object.values(lab.devices)) {
    if (!Array.isArray(group)) throw new CLIError("ACT did not return usable device addresses.", 1);
    for (const device of group) {
      if (
        !isRecord(device) ||
        typeof device.hostname !== "string" ||
        !device.hostname.trim() ||
        typeof device.internal_ip !== "string" ||
        !device.internal_ip.trim()
      ) {
        throw new CLIError("ACT did not return usable device addresses.", 1);
      }
      rows.push({ hostname: device.hostname, internal_ip: device.internal_ip });
    }
  }
  return rows;
}

function seconds(value: string): number {
  const ms = Number(value) * 1_000;
  if (!Number.isFinite(ms) || ms <= 0) throw new InvalidArgumentError("Use a positive finite number of seconds.");
  return ms;
}

function terminal(value: Scalar): string {
  return String(value).replace(
    /[\p{Cc}\p{Cf}]/gu,
    (character) => `\\u${character.codePointAt(0)!.toString(16).padStart(4, "0")}`,
  );
}

function select(record: ACTRecord, fields: Field[]): DisplayRecord {
  const result: DisplayRecord = {};
  for (const field of fields) {
    const value = record[field];
    if (
      (typeof value === "string" || typeof value === "number" || typeof value === "boolean") &&
      typeof value === fieldTypes[field] &&
      (typeof value !== "number" || Number.isFinite(value))
    )
      result[field] = value;
  }
  return result;
}

function render(result: ACTRecord[] | ACTRecord | undefined, fields: Field[], json: boolean, stdout: Writable): void {
  const selected = Array.isArray(result)
    ? result.map((record) => select(record, fields))
    : result && select(result, fields);
  if (json) {
    stdout.write(`${JSON.stringify(selected ?? null)}\n`);
  } else if (Array.isArray(selected)) {
    if (selected.length === 0) {
      stdout.write("No matching resources.\n");
      return;
    }
    const rows = [
      fields.map(String),
      ...selected.map((record) => fields.map((field) => terminal(record[field] ?? "-"))),
    ];
    const widths = fields.map((field, index) =>
      rows.reduce((width, row) => Math.max(width, row[index]!.length), field.length),
    );
    stdout.write(
      rows
        .map((row) =>
          row
            .map((value, index) => value.padEnd(widths[index]!))
            .join("  ")
            .trimEnd(),
        )
        .join("\n") + "\n",
    );
  } else if (selected) {
    const lines = Object.entries(selected).map(([field, value]) => `${field}: ${terminal(value)}`);
    stdout.write(lines.length ? lines.join("\n") + "\n" : "No selected fields returned.\n");
  } else {
    stdout.write("ACT accepted the request.\n");
  }
}

function nonempty(value: string): string {
  if (!value.trim()) throw new InvalidArgumentError("A nonempty value is required.");
  return value;
}

function resourceId(value: string): string {
  if (value === "." || value === "..") throw new InvalidArgumentError("A resource ID cannot be a dot segment.");
  return nonempty(value);
}

function stateValue(value: string): number {
  const state = Object.entries(LAB_STATES).find(([name]) => name === value.toUpperCase());
  if (!state) throw new InvalidArgumentError(`Use a state name: ${Object.keys(LAB_STATES).join(", ").toLowerCase()}.`);
  return state[1];
}

async function credentials(
  flags: Flags,
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<{ baseUrl: string; apiKey: string }> {
  let file: NodeJS.ProcessEnv = {};
  try {
    file = parseEnv(await readFile(resolve(cwd, flags.envFile ?? ".env"), "utf8"));
  } catch (error) {
    if (flags.envFile !== undefined || !(error instanceof Error && "code" in error && error.code === "ENOENT")) {
      throw new CLIError("Cannot read the selected environment file.", 2);
    }
  }
  const baseUrl = env.ACT_URL ?? file.ACT_URL;
  const apiKey = env.ACT_API_KEY ?? file.ACT_API_KEY;
  if (!baseUrl?.trim()) throw new CLIError("Set ACT_URL in the environment or selected environment file.", 2);
  if (!apiKey?.trim()) throw new CLIError("Set ACT_API_KEY in the environment or selected environment file.", 2);
  return { baseUrl, apiKey };
}

async function confirmAction(
  prompt: string,
  input: Readable & { isTTY?: boolean },
  stderr: Writable & { isTTY?: boolean },
): Promise<void> {
  if (!input.isTTY || !stderr.isTTY)
    throw new CLIError("An interactive terminal is required. Use --yes to authorize this action.", 2);
  const lines = createInterface({ input, terminal: false });
  try {
    stderr.write(`${prompt} [y/N] `);
    for await (const answer of lines) {
      if (/^(y|yes)$/iu.test(answer.trim())) return;
      break;
    }
    throw new CLIError("Action declined. No ACT request was sent.", 1);
  } finally {
    lines.close();
  }
}

function diagnostic(error: unknown): string {
  if (error instanceof CLIError) return error.message;
  if (error instanceof ACTError) {
    return `ACT request failed (${error.code}${error.status === undefined ? "" : ` ${error.status}`}).`;
  }
  return "The command failed. No automatic retry was attempted.";
}

export async function runCLI(args: string[], options: CLIOptions = {}): Promise<number> {
  const {
    cwd = process.cwd(),
    env = process.env,
    input = process.stdin,
    stdout = process.stdout,
    stderr = process.stderr,
  } = options;
  let status = 0;
  const program = new Command()
    .name("act")
    .description("Manage ACT labs through the ACT client.")
    .option("--env-file <path>", "Read this file instead of .env in the current directory", nonempty)
    .option("--json", "Write selected result fields as JSON")
    .configureHelp({ showGlobalOptions: true })
    .configureOutput({
      writeOut: (text) => {
        stdout.write(text);
      },
      writeErr: (text) => {
        stderr.write(text);
      },
    })
    .exitOverride();

  const execute = async (command: Command): Promise<void> => {
    const group = command.parent!.name();
    const action = command.name();
    const flags = command.optsWithGlobals<Flags>();
    const id = command.args[0]!;
    const mutation = mutations.has(`${group} ${action}`);
    if (action === "update" && flags.name === undefined && flags.description === undefined) {
      throw new CLIError("An update requires --name or --description.", 2);
    }
    let topologyFile: ACTRecord | undefined;
    if (group === "topologies" && action === "create") {
      try {
        const parsed: unknown = JSON.parse(await readFile(resolve(cwd, flags.file!), "utf8"));
        if (!isRecord(parsed)) throw new Error();
        topologyFile = parsed;
      } catch {
        throw new CLIError("The topology file must contain a readable JSON object.", 2);
      }
    }
    const connection = await credentials(flags, cwd, env);
    let client: ACTClient;
    try {
      client = new ACTClient({ ...connection, ...(options.fetch ? { fetch: options.fetch } : {}) });
    } catch {
      throw new CLIError(
        "ACT_URL must be an HTTPS origin, or an HTTP loopback origin, without credentials, a query, or a path.",
        2,
      );
    }
    if (mutation && !flags.yes) {
      const target =
        action === "create"
          ? `${terminal(flags.name!)} from ${terminal(group === "labs" ? flags.topology! : flags.file!)}`
          : terminal(id);
      await confirmAction(`${action} ${group === "labs" ? "lab" : "topology"} ${target}?`, input, stderr);
    }
    const session = await client.connect();
    try {
      const owner = flags.all ? undefined : session.user_name;
      if (action === "list" && !flags.all && !owner) {
        throw new CLIError("ACT did not return a user name. Use --all for a tenant-wide list.", 1);
      }
      const name = flags.name === undefined ? {} : { name: flags.name };
      let result: ACTRecord[] | ACTRecord | undefined;
      switch (`${group} ${action}`) {
        case "labs list":
          result = await client.listLabs({
            ...name,
            ...(owner ? { user: owner } : {}),
            ...(flags.state === undefined ? {} : { state: flags.state }),
          });
          break;
        case "topologies list":
          result = await client.listTopologies({ ...name, ...(owner ? { created_by: owner } : {}) });
          break;
        case "labs show":
          result = await client.getLab(id);
          break;
        case "labs devices":
          result = devices(await client.getLab(id));
          break;
        case "topologies show":
          result = await client.getTopology(id);
          break;
        case "operations show":
          result = await client.getOperation(id);
          break;
        case "operations wait": {
          const operation = await client.waitForOperation(id, {
            ...(flags.timeout === undefined ? {} : { waitTimeoutMs: flags.timeout }),
            ...(flags.interval === undefined ? {} : { pollIntervalMs: flags.interval }),
          });
          result = select(operation, operationFields);
          if (isRecord(operation.result) && typeof operation.result.id === "string" && operation.result.id.trim())
            result.result_id = operation.result.id;
          if (
            operation.is_completed !== true ||
            typeof operation.status !== "string" ||
            operation.status.toLowerCase() !== "completed"
          ) {
            status = 1;
            stderr.write("ACT operation did not complete successfully.\n");
          }
          break;
        }
        case "topologies create":
          result = await client.createTopology({
            name: flags.name!,
            file: topologyFile!,
            ...(flags.description === undefined ? {} : { description: flags.description }),
          });
          break;
        case "topologies delete":
          result = await client.deleteTopology(id);
          break;
        case "labs create":
          result = await client.createLab({
            name: flags.name!,
            topology_definition: flags.topology!,
            ...(flags.description === undefined ? {} : { description: flags.description }),
          });
          break;
        case "labs update":
          result = await client.updateLab(id, {
            ...name,
            ...(flags.description === undefined ? {} : { description: flags.description }),
          });
          break;
        case "labs delete":
          result = await client.deleteLab(id);
          break;
        case "labs deploy":
          result = await client.deployLab(id);
          break;
        case "labs undeploy":
          result = await client.undeployLab(id);
          break;
        case "labs start":
          result = await client.startLab(id);
          break;
        case "labs stop":
          result = await client.stopLab(id);
          break;
      }
      let fields = group === "topologies" ? topologyFields : group === "operations" ? operationFields : labFields;
      if (action === "list")
        fields = group === "labs" ? ["id", "name", "state"] : ["id", "name", "topology_pathname", "device_count"];
      if (mutation) fields = [...fields, ...operationFields.filter((field) => !fields.includes(field))];
      if (group === "operations" && action === "wait") fields = [...operationFields, "result_id"];
      if (group === "labs" && action === "devices") fields = ["hostname", "internal_ip"];
      render(result, fields, flags.json ?? false, stdout);
    } finally {
      try {
        await client.disconnect();
      } catch (error) {
        stderr.write(`Logout failed: ${diagnostic(error)}\n`);
        status = 1;
      }
    }
  };

  const labs = program.command("labs").description("List, inspect, and manage labs");
  labs
    .command("list")
    .description("List your labs, or all labs with --all")
    .option("--all", "List resources across the tenant")
    .option("--name <name>", "Filter by lab name", nonempty)
    .addOption(new Option("--state <state>", "Filter by state name, such as ready").argParser(stateValue));
  labs.command("show").description("Show selected lab fields").argument("<id>", "Exact lab ID", resourceId);
  labs.command("devices").description("Show selected device addresses").argument("<id>", "Exact lab ID", resourceId);
  labs
    .command("create")
    .description("Create a lab from an existing topology filename")
    .requiredOption("--name <name>", "Lab name", nonempty)
    .requiredOption("--topology <filename>", "Existing topology_pathname, not a topology ID", nonempty)
    .option("--description <text>", "Lab description");
  labs
    .command("update")
    .description("Change a lab name or description")
    .argument("<id>", "Exact lab ID", resourceId)
    .option("--name <name>", "New lab name", nonempty)
    .option("--description <text>", "New description. An empty string clears it");
  for (const action of ["delete", "deploy", "undeploy", "start", "stop"]) {
    labs
      .command(action)
      .description(`Request the ${action} action for a lab`)
      .argument("<id>", "Exact lab ID", resourceId);
  }
  const topologies = program.command("topologies").description("Find and manage topologies for lab creation");
  topologies
    .command("list")
    .description("List your topologies, or all topologies with --all")
    .option("--all", "List resources across the tenant")
    .option("--name <name>", "Filter by topology name", nonempty);
  topologies
    .command("show")
    .description("Show selected topology metadata")
    .argument("<id>", "Exact topology ID", resourceId);
  topologies
    .command("create")
    .description("Create a topology from a JSON file")
    .requiredOption("--name <name>", "Topology name", nonempty)
    .requiredOption("--file <path>", "JSON topology document", nonempty)
    .option("--description <text>", "Topology description");
  topologies
    .command("delete")
    .description("Delete an exact topology")
    .argument("<id>", "Exact topology ID", resourceId);
  const operations = program.command("operations").description("Inspect asynchronous operation status");
  operations
    .command("show")
    .description("Show operation status without waiting")
    .argument("<id>", "Exact operation ID", resourceId);
  operations
    .command("wait")
    .description("Wait for successful operation completion")
    .argument("<id>", "Exact operation ID", resourceId)
    .option("--timeout <seconds>", "Total wait limit in seconds (default: 1800)", seconds)
    .option("--interval <seconds>", "Polling interval in seconds (default: 10)", seconds);
  for (const group of [labs, topologies, operations]) {
    for (const command of group.commands) {
      if (mutations.has(`${group.name()} ${command.name()}`))
        command.option("--yes", "Authorize this action without a prompt");
      command.action(function (this: Command) {
        return execute(this);
      });
    }
    group.action(() => {
      group.outputHelp();
    });
  }
  program.action(() => {
    program.outputHelp();
  });
  try {
    await program.parseAsync(args, { from: "user" });
    return status;
  } catch (error) {
    if (error instanceof CommanderError) return error.exitCode === 0 ? 0 : 2;
    stderr.write(`${diagnostic(error)}\n`);
    return error instanceof CLIError ? error.status : 1;
  }
}
