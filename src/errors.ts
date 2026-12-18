import type {
  ACTErrorCode,
  ACTValidationIssue,
  LabLifecycleErrorCode,
  LabLifecycleStage,
  LabSubmissionOutcome,
} from "./types.js";
import { isRecord, nonemptyString } from "./validation.js";

/** The code, followed by the HTTP status when there is one, as failure messages show them. */
export function failureDetail(code: string, status?: number): string {
  return status === undefined ? code : `${code} ${status}`;
}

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
  #validationIssues: readonly ACTValidationIssue[] | undefined;

  constructor(
    public readonly code: ACTErrorCode,
    public readonly method: string,
    public readonly path: string,
    public readonly status?: number,
    validationIssues?: unknown,
  ) {
    super(`${method} ${path} failed (${failureDetail(code, status)})`);
    this.name = "ACTError";
    if (code === "http" && status === 422 && Array.isArray(validationIssues)) {
      const issues: ACTValidationIssue[] = [];
      for (const issue of validationIssues) {
        if (!isRecord(issue) || !Array.isArray(issue.loc) || !nonemptyString(issue.msg) || !nonemptyString(issue.type))
          continue;
        const loc: unknown[] = [...issue.loc];
        if (
          !loc.every(
            (segment): segment is string | number => typeof segment === "string" || Number.isSafeInteger(segment),
          )
        )
          continue;
        issues.push(Object.freeze({ loc: Object.freeze(loc), msg: issue.msg, type: issue.type }));
      }
      if (issues.length) this.#validationIssues = Object.freeze(issues);
    }
  }

  get validationIssues(): readonly ACTValidationIssue[] | undefined {
    return this.#validationIssues;
  }
}
