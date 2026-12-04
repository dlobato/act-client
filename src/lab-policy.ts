import type { LabAction, LabActionAvailability } from "./types.js";

export const LAB_STATES = Object.freeze({
  READY: 0,
  PENDING: 1,
  RUNNING: 2,
  STOPPING: 3,
  STOPPED: 4,
  DEPLOYING: 5,
  UNDEPLOYING: 6,
  REBOOTING: 7,
  STARTING: 8,
  FAILED: 9,
  DEPLOYMENT_FAILED: 10,
  NODE_QUOTA_REACHED: 11,
  CONFIGURING: 12,
} as const);

export const transitionalLabStates: readonly unknown[] = [
  LAB_STATES.PENDING,
  LAB_STATES.STOPPING,
  LAB_STATES.DEPLOYING,
  LAB_STATES.UNDEPLOYING,
  LAB_STATES.REBOOTING,
  LAB_STATES.STARTING,
  LAB_STATES.CONFIGURING,
];

export function getLabActionAvailability(state: unknown, action: LabAction): LabActionAvailability {
  if (transitionalLabStates.includes(state)) {
    return { status: "blocked", reason: "Wait for the current lab transition to finish." };
  }
  if (state === LAB_STATES.READY) {
    if (action === "deploy") return { status: "allowed" };
    if (action === "undeploy") return { status: "unknown", reason: "Undeploy from Ready lacks cleanup evidence." };
    return { status: "blocked", reason: "Deploy the lab first." };
  }
  if (state === LAB_STATES.DEPLOYMENT_FAILED) {
    if (action === "deploy") return { status: "allowed" };
    if (action === "undeploy")
      return { status: "unknown", reason: "Cleanup after a failed deployment is unsupported." };
    return { status: "blocked", reason: "Deploy the lab again after you confirm that its topology exists." };
  }
  if (state === LAB_STATES.STOPPED) {
    if (action === "start" || action === "undeploy") return { status: "allowed" };
    return { status: "blocked", reason: "The lab is already deployed and stopped." };
  }
  if (state === LAB_STATES.RUNNING) {
    if (action === "stop" || action === "undeploy") return { status: "allowed" };
    return { status: "blocked", reason: "The lab is already deployed and running." };
  }
  return { status: "unknown", reason: "The lab state or its recovery policy is unsupported." };
}
