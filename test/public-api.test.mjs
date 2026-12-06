import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import * as api from "../dist/index.js";
import { assertCompiles } from "./public-api-consumer.mjs";

test("the package retains its complete public runtime exports and client methods", () => {
  assert.deepEqual(Object.keys(api), [
    "ACTClient",
    "ACTError",
    "LAB_STATES",
    "LabLifecycleError",
    "getLabActionAvailability",
    "getTopologyValidationFailure",
  ]);
  assert.deepEqual(Object.getOwnPropertyNames(api.ACTClient.prototype), [
    "constructor",
    "connect",
    "disconnect",
    "listLabs",
    "getLab",
    "createLab",
    "updateLab",
    "deleteLab",
    "deployLab",
    "undeployLab",
    "startLab",
    "stopLab",
    "ensureLabRunning",
    "listTopologies",
    "getTopology",
    "createTopology",
    "updateTopology",
    "deleteTopology",
    "getOperation",
    "waitForOperation",
  ]);
});

test("a strict consumer can import every public type and call every client method", () => {
  assertCompiles(resolve("test/public-api-consumer.mts"));
});
