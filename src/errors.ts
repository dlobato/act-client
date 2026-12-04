import type { ACTErrorCode, LabLifecycleErrorCode, LabLifecycleStage, LabSubmissionOutcome } from "./types.js";

export class LabLifecycleError extends Error {
  constructor(
    public readonly code: LabLifecycleErrorCode,
    public readonly labId: string,
    public readonly stage: LabLifecycleStage,
    public readonly submissionOutcome: LabSubmissionOutcome,
    public readonly operationId?: string,
    public readonly status?: number,
  ) {
    super(
      `Lab lifecycle stopped (${code}, ${stage}, submission: ${submissionOutcome}). ACT can still complete submitted work.`,
    );
    this.name = "LabLifecycleError";
  }
}

export class ACTError extends Error {
  constructor(
    public readonly code: ACTErrorCode,
    public readonly method: string,
    public readonly path: string,
    public readonly status?: number,
  ) {
    super(`${method} ${path} failed (${code}${status === undefined ? "" : ` ${status}`})`);
    this.name = "ACTError";
  }
}
