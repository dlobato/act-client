import assert from "node:assert/strict";
import ts from "typescript";

export const consumerSource = `
import { ACTClient, ACTError, LabLifecycleError, LAB_STATES, getLabActionAvailability } from "@dlobato/act-client";
import type {
  ACTRecord, RequestOptions, WaitForOperationOptions, ACTClientOptions,
  SessionMetadata, ListOptions, LabFilters, TopologyFilters, CreateLabRequest,
  UpdateLabRequest, CreateTopologyRequest, LabAction, LabActionAvailability,
  LabLifecycleStage, LabSubmissionOutcome, LabOperationReceipt,
  LabLifecycleUpdate, EnsureLabRunningOptions, LabLifecycleErrorCode, ACTErrorCode,
} from "@dlobato/act-client";

export async function consume(input: {
  client: ACTClientOptions;
  request: RequestOptions;
  wait: WaitForOperationOptions;
  list: ListOptions;
  labs: LabFilters;
  topologies: TopologyFilters;
  createLab: CreateLabRequest;
  updateLab: UpdateLabRequest;
  createTopology: CreateTopologyRequest;
  lifecycle: EnsureLabRunningOptions;
  action: LabAction;
  stage: LabLifecycleStage;
  submission: LabSubmissionOutcome;
  update: LabLifecycleUpdate;
  receipt: LabOperationReceipt;
  lifecycleCode: LabLifecycleErrorCode;
  code: ACTErrorCode;
}) {
  const client = new ACTClient(input.client);
  const session: SessionMetadata = await client.connect(input.request);
  const records: ACTRecord[] = await client.listLabs(input.labs, input.list);
  const topologyRecords: ACTRecord[] = await client.listTopologies(input.topologies, input.list);
  const running: ACTRecord = await client.ensureLabRunning("lab", input.lifecycle);
  const operation: ACTRecord = await client.waitForOperation("operation", input.wait);
  const results: (ACTRecord | undefined)[] = await Promise.all([
    client.getLab("lab", input.request),
    client.createLab(input.createLab, input.request),
    client.updateLab("lab", input.updateLab, input.request),
    client.deleteLab("lab", input.request),
    client.deployLab("lab", input.request),
    client.undeployLab("lab", input.request),
    client.startLab("lab", input.request),
    client.stopLab("lab", input.request),
    client.getTopology("topology", input.request),
    client.createTopology(input.createTopology, input.request),
    client.deleteTopology("topology", input.request),
    client.getOperation("operation", input.request),
  ]);
  const availability: LabActionAvailability = getLabActionAvailability(LAB_STATES.READY, input.action);
  const error = new ACTError(input.code, "GET", "/labs", 401);
  const lifecycleError = new LabLifecycleError(input.lifecycleCode, "lab", input.stage, input.submission, "op", 401);
  const status: number | undefined = lifecycleError.status;
  const submitted: true | undefined = input.update.submitted;
  await client.disconnect(input.request);
  return { session, records, topologyRecords, running, operation, results, availability, error, status, submitted };
}

// @ts-expect-error The package exposes only its public root.
import { ACTClient as HiddenClient } from "@dlobato/act-client/dist/index.js";
// @ts-expect-error Internal helpers are not package exports.
import { request as hiddenRequest } from "@dlobato/act-client/request";
`;

export function assertCompiles(fileName, source = consumerSource) {
  const options = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    strict: true,
    exactOptionalPropertyTypes: true,
    noUncheckedIndexedAccess: true,
    verbatimModuleSyntax: true,
    types: [],
    noEmit: true,
  };
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (path, ...args) =>
    path === fileName ? ts.createSourceFile(path, source, options.target, true) : getSourceFile(path, ...args);
  const program = ts.createProgram([fileName], options, host);
  const errors = ts
    .getPreEmitDiagnostics(program)
    .map((error) => ts.flattenDiagnosticMessageText(error.messageText, "\n"));
  assert.deepEqual(errors, []);
}
