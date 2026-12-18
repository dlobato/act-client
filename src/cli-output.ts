import type { Writable } from "node:stream";
import type { ACTRecord } from "./types.js";

// What the CLI prints: the selected fields of each record, as a table, key-value lines, or JSON.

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
export type Field = keyof typeof fieldTypes;
export const labFields: Field[] = ["id", "name", "description", "state", "user", "topology_definition"];
export const topologyFields: Field[] = [
  "id",
  "name",
  "created_by",
  "topology_pathname",
  "diagram_pathname",
  "device_count",
];
export const operationFields: Field[] = ["id", "schema_type", "status", "is_completed"];

export function terminal(value: Scalar): string {
  return String(value).replace(
    /[\p{Cc}\p{Cf}]/gu,
    (character) => `\\u${character.codePointAt(0)!.toString(16).padStart(4, "0")}`,
  );
}

export function select(record: ACTRecord, fields: Field[]): DisplayRecord {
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

export function render(
  result: ACTRecord[] | ACTRecord | undefined,
  fields: Field[],
  json: boolean,
  stdout: Writable,
): void {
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
