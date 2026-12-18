import { defineConfig } from "eslint/config";
import sonarjs from "eslint-plugin-sonarjs";
import base from "./eslint.config.mjs";

// SonarJS's recommended rules, downgraded from error to warn so the report never fails the run.
const sonarWarnings = Object.fromEntries(
  Object.entries(sonarjs.configs.recommended.rules).map(([rule, setting]) => {
    const [level, ...options] = Array.isArray(setting) ? setting : [setting];
    return [rule, level === "off" ? "off" : ["warn", ...options]];
  }),
);

// Readability report for `npm run complexity`. Warnings only; the refactor target, not yet a lint gate.
export default defineConfig(
  base,
  {
    files: ["src/**/*.ts"],
    plugins: { sonarjs },
    rules: {
      ...sonarWarnings,
      "sonarjs/cognitive-complexity": ["warn", 15],
      complexity: ["warn", 15],
      "max-lines-per-function": ["warn", { max: 60, skipBlankLines: true, skipComments: true }],
      "max-lines": ["warn", { max: 400, skipBlankLines: true, skipComments: true }],
      "max-depth": ["warn", 4],
      "max-params": ["warn", 4],
    },
  },
  {
    // ACTError and LabLifecycleError are public; changing their positional constructors would break callers.
    files: ["src/errors.ts"],
    rules: { "max-params": "off" },
  },
);
