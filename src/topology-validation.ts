import type { ACTRecord, TopologyValidationFailure } from "./types.js";
import { isRecord, nonemptyString } from "./validation.js";

export function getTopologyValidationFailure(operation: ACTRecord | undefined): TopologyValidationFailure | undefined {
  if (
    !isRecord(operation) ||
    operation.is_completed !== true ||
    typeof operation.status !== "string" ||
    operation.status.toLowerCase() !== "failed"
  )
    return undefined;
  const result = operation.result;
  if (
    !isRecord(result) ||
    result.schema_type !== "error" ||
    result.operation !== "validate_topology_definition" ||
    !nonemptyString(result.error)
  )
    return undefined;
  return result as TopologyValidationFailure;
}
