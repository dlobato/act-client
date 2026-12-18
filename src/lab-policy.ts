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

interface SettledPolicy {
  /** Why any action not listed in `except` is blocked. */
  blocked: string;
  except: Partial<Record<LabAction, LabActionAvailability>>;
}

const allowed = { status: "allowed" } as const;

// Settled states with a known recovery policy; every other non-transitional state is unsupported.
const settledPolicies = new Map<unknown, SettledPolicy>([
  [
    LAB_STATES.READY,
    {
      blocked: "Deploy the lab first.",
      except: {
        deploy: allowed,
        undeploy: { status: "unknown", reason: "Undeploy from Ready lacks cleanup evidence." },
      },
    },
  ],
  [
    LAB_STATES.DEPLOYMENT_FAILED,
    {
      blocked: "Deploy the lab again after you confirm that its topology exists.",
      except: {
        deploy: allowed,
        undeploy: { status: "unknown", reason: "Cleanup after a failed deployment is unsupported." },
      },
    },
  ],
  [
    LAB_STATES.STOPPED,
    { blocked: "The lab is already deployed and stopped.", except: { start: allowed, undeploy: allowed } },
  ],
  [
    LAB_STATES.RUNNING,
    { blocked: "The lab is already deployed and running.", except: { stop: allowed, undeploy: allowed } },
  ],
]);

export function getLabActionAvailability(state: unknown, action: LabAction): LabActionAvailability {
  if (transitionalLabStates.includes(state)) {
    return { status: "blocked", reason: "Wait for the current lab transition to finish." };
  }
  const policy = settledPolicies.get(state);
  if (!policy) return { status: "unknown", reason: "The lab state or its recovery policy is unsupported." };
  // hasOwn keeps inherited names such as "toString" from matching; copies keep callers from editing the table.
  const exception = Object.hasOwn(policy.except, action) ? policy.except[action] : undefined;
  return exception ? { ...exception } : { status: "blocked", reason: policy.blocked };
}
