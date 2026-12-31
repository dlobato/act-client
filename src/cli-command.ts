import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import type { Readable, Writable } from "node:stream";
import { parseEnv } from "node:util";
import { Command, CommanderError, InvalidArgumentError, Option } from "commander";
import { ACTClient } from "./client.js";
import { ACTError, failureDetail } from "./errors.js";
import { LAB_STATES } from "./lab-policy.js";
import type { ACTRecord, RequestOptions } from "./types.js";
import { isRecord, nonemptyString } from "./validation.js";
import { type Field, labFields, operationFields, render, select, terminal, topologyFields } from "./cli-output.js";

interface CLIOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  fetch?: typeof globalThis.fetch;
  input?: Readable & { isTTY?: boolean };
  stdout?: Writable;
  stderr?: Writable & { isTTY?: boolean };
  /** Cancels the active request, wait, or prompt. Logout still runs. */
  signal?: AbortSignal;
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

function devices(lab: ACTRecord | undefined): ACTRecord[] {
  if (!isRecord(lab?.devices)) throw new CLIError("ACT did not return usable device addresses.", 1);
  const rows: ACTRecord[] = [];
  for (const group of Object.values(lab.devices)) {
    if (!Array.isArray(group)) throw new CLIError("ACT did not return usable device addresses.", 1);
    for (const device of group) {
      if (!isRecord(device) || !nonemptyString(device.hostname) || !nonemptyString(device.internal_ip)) {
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
  if (!nonemptyString(baseUrl)) throw new CLIError("Set ACT_URL in the environment or selected environment file.", 2);
  if (!nonemptyString(apiKey))
    throw new CLIError("Set ACT_API_KEY in the environment or selected environment file.", 2);
  // Otherwise a `.env` in an untrusted directory could send the user's exported key to its own server.
  if (flags.envFile === undefined && env.ACT_URL === undefined && env.ACT_API_KEY !== undefined) {
    throw new CLIError(
      "ACT_API_KEY is set in the environment, but ACT_URL comes from .env. Set ACT_URL in the environment, or select the file with --env-file.",
      2,
    );
  }
  return { baseUrl, apiKey };
}

async function confirmAction(prompt: string, { input, stderr, signal }: Required<CLIOptions>): Promise<void> {
  if (!input.isTTY || !stderr.isTTY)
    throw new CLIError("An interactive terminal is required. Use --yes to authorize this action.", 2);
  const lines = createInterface({ input, terminal: false, signal });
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
    return `ACT request failed (${failureDetail(error.code, error.status)}).`;
  }
  return "The command failed. No automatic retry was attempted.";
}

type Result = ACTRecord[] | ACTRecord | undefined;

interface CommandContext {
  client: ACTClient;
  id: string;
  flags: Flags;
  owner: string | undefined;
  topologyFile: ACTRecord | undefined;
  /** Passed to every ACT call so an interrupt can cancel it. */
  options: RequestOptions;
  /** Reports a failure on stderr and makes the command exit 1 after it prints its result. */
  warn: (message: string) => void;
}

interface CommandHandler {
  fields: Field[];
  /** Present on commands that change ACT: the question asked before the change unless --yes is given. */
  prompt?: (target: { flags: Flags; id: string }) => string;
  run: (context: CommandContext) => Promise<Result>;
}

/** Drops undefined values so optional request fields stay absent. */
function defined<T extends Record<string, unknown>>(values: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}

const withOperationFields = (fields: Field[]): Field[] => [
  ...fields,
  ...operationFields.filter((field) => !fields.includes(field)),
];
const labChangeFields = withOperationFields(labFields);
const topologyChangeFields = withOperationFields(topologyFields);

function labChange(action: string, run: CommandHandler["run"]): CommandHandler {
  return { fields: labChangeFields, prompt: ({ id }) => `${action} lab ${terminal(id)}?`, run };
}

async function waitForOperation({ client, id, flags, warn, options }: CommandContext): Promise<ACTRecord> {
  const operation = await client.waitForOperation(id, {
    ...options,
    ...defined({ waitTimeoutMs: flags.timeout, pollIntervalMs: flags.interval }),
  });
  const result: ACTRecord = select(operation, operationFields);
  if (isRecord(operation.result) && typeof operation.result.id === "string" && operation.result.id.trim())
    result.result_id = operation.result.id;
  if (
    operation.is_completed !== true ||
    typeof operation.status !== "string" ||
    operation.status.toLowerCase() !== "completed"
  ) {
    warn("ACT operation did not complete successfully.");
  }
  return result;
}

// Every subcommand registered in runCLI, keyed by "group action".
const handlers: Record<string, CommandHandler> = {
  "labs list": {
    fields: ["id", "name", "state"],
    run: ({ client, flags, owner, options }) =>
      client.listLabs(defined({ name: flags.name, user: owner, state: flags.state }), options),
  },
  "labs show": { fields: labFields, run: ({ client, id, options }) => client.getLab(id, options) },
  "labs devices": {
    fields: ["hostname", "internal_ip"],
    run: async ({ client, id, options }) => devices(await client.getLab(id, options)),
  },
  "labs create": {
    fields: labChangeFields,
    prompt: ({ flags }) => `create lab ${terminal(flags.name!)} from ${terminal(flags.topology!)}?`,
    run: ({ client, flags, options }) =>
      client.createLab(
        {
          name: flags.name!,
          topology_definition: flags.topology!,
          ...defined({ description: flags.description }),
        },
        options,
      ),
  },
  "labs update": labChange("update", ({ client, id, flags, options }) =>
    client.updateLab(id, defined({ name: flags.name, description: flags.description }), options),
  ),
  "labs delete": labChange("delete", ({ client, id, options }) => client.deleteLab(id, options)),
  "labs deploy": labChange("deploy", ({ client, id, options }) => client.deployLab(id, options)),
  "labs undeploy": labChange("undeploy", ({ client, id, options }) => client.undeployLab(id, options)),
  "labs start": labChange("start", ({ client, id, options }) => client.startLab(id, options)),
  "labs stop": labChange("stop", ({ client, id, options }) => client.stopLab(id, options)),
  "topologies list": {
    fields: ["id", "name", "topology_pathname", "device_count"],
    run: ({ client, flags, owner, options }) =>
      client.listTopologies(defined({ name: flags.name, created_by: owner }), options),
  },
  "topologies show": { fields: topologyFields, run: ({ client, id, options }) => client.getTopology(id, options) },
  "topologies create": {
    fields: topologyChangeFields,
    prompt: ({ flags }) => `create topology ${terminal(flags.name!)} from ${terminal(flags.file!)}?`,
    run: ({ client, flags, topologyFile, options }) =>
      client.createTopology(
        {
          name: flags.name!,
          file: topologyFile!,
          ...defined({ description: flags.description }),
        },
        options,
      ),
  },
  "topologies delete": {
    fields: topologyChangeFields,
    prompt: ({ id }) => `delete topology ${terminal(id)}?`,
    run: ({ client, id, options }) => client.deleteTopology(id, options),
  },
  "operations show": { fields: operationFields, run: ({ client, id, options }) => client.getOperation(id, options) },
  "operations wait": { fields: [...operationFields, "result_id"], run: waitForOperation },
};

async function readTopologyFile(cwd: string, file: string): Promise<ACTRecord> {
  try {
    const parsed: unknown = JSON.parse(await readFile(resolve(cwd, file), "utf8"));
    if (!isRecord(parsed)) throw new Error();
    return parsed;
  } catch {
    throw new CLIError("The topology file must contain a readable JSON object.", 2);
  }
}

function createClient(connection: { baseUrl: string; apiKey: string }, fetch: typeof globalThis.fetch): ACTClient {
  try {
    return new ACTClient({ ...connection, fetch });
  } catch {
    throw new CLIError(
      "ACT_URL must be an HTTPS origin, or an HTTP loopback origin, without credentials, a query, or a path.",
      2,
    );
  }
}

/** Runs one subcommand and returns its exit status. */
async function execute(command: Command, io: Required<CLIOptions>): Promise<number> {
  const { cwd, env, stdout, stderr, signal } = io;
  let status = 0;
  const key = `${command.parent!.name()} ${command.name()}`;
  const handler = handlers[key]!;
  const flags = command.optsWithGlobals<Flags>();
  const id = command.args[0]!;
  if (key === "labs update" && flags.name === undefined && flags.description === undefined) {
    throw new CLIError("An update requires --name or --description.", 2);
  }
  const topologyFile = key === "topologies create" ? await readTopologyFile(cwd, flags.file!) : undefined;
  const client = createClient(await credentials(flags, cwd, env), io.fetch);
  if (handler.prompt && !flags.yes) await confirmAction(handler.prompt({ flags, id }), io);
  const session = await client.connect({ signal });
  try {
    const owner = flags.all ? undefined : session.user_name;
    if (command.name() === "list" && !flags.all && !owner) {
      throw new CLIError("ACT did not return a user name. Use --all for a tenant-wide list.", 1);
    }
    const warn = (message: string) => {
      stderr.write(`${message}\n`);
      status = 1;
    };
    const result = await handler.run({ client, id, flags, owner, topologyFile, warn, options: { signal } });
    render(result, handler.fields, flags.json ?? false, stdout);
  } finally {
    try {
      await client.disconnect();
    } catch (error) {
      stderr.write(`Logout failed: ${diagnostic(error)}\n`);
      status = 1;
    }
  }
  return status;
}

function addLabCommands(program: Command): Command {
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
  return labs;
}

function addTopologyCommands(program: Command): Command {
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
  return topologies;
}

function addOperationCommands(program: Command): Command {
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
  return operations;
}

export async function runCLI(args: string[], options: CLIOptions = {}): Promise<number> {
  const io: Required<CLIOptions> = {
    cwd: process.cwd(),
    env: process.env,
    fetch: globalThis.fetch,
    input: process.stdin,
    stdout: process.stdout,
    stderr: process.stderr,
    signal: new AbortController().signal,
    ...options,
  };
  const { stdout, stderr } = io;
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
  for (const group of [addLabCommands(program), addTopologyCommands(program), addOperationCommands(program)]) {
    for (const command of group.commands) {
      if (handlers[`${group.name()} ${command.name()}`]?.prompt)
        command.option("--yes", "Authorize this action without a prompt");
      command.action(async function (this: Command) {
        status = await execute(this, io);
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
