/**
 * Lint rules for reasoned-absence. Use with ESLint 9 or later (flat config):
 *
 *     import reasonedAbsence from "reasoned-absence/eslint";
 *     export default [
 *       reasonedAbsence.configs.recommended, // or recommendedTypeChecked (needs projectService)
 *       { rules: { "reasoned-absence/no-unchecked-import": ["error", { modules: ["legacy-lib"] }] } },
 *     ];
 */
import type { ESLint, Linter, Rule } from "eslint";
import noAbsentCast from "./no-absent-cast.js";
import noAbsentInString from "./no-absent-in-string.js";
import noAbsentInUnknown from "./no-absent-in-unknown.js";
import noCatchAllInPolicy from "./no-catch-all-in-policy.js";
import noPresenceCheckOnAbsent from "./no-presence-check-on-absent.js";
import noUncheckedImport from "./no-unchecked-import.js";

export const rules: Record<string, Rule.RuleModule> = {
  "no-unchecked-import": noUncheckedImport,
  "no-catch-all-in-policy": noCatchAllInPolicy,
  // Type-aware: need parserOptions.projectService (see recommendedTypeChecked).
  "no-absent-cast": noAbsentCast,
  "no-absent-in-string": noAbsentInString,
  "no-absent-in-unknown": noAbsentInUnknown,
  "no-presence-check-on-absent": noPresenceCheckOnAbsent,
};

const plugin: ESLint.Plugin & { configs: { recommended: Linter.Config; recommendedTypeChecked: Linter.Config } } = {
  meta: { name: "reasoned-absence/eslint", version: "0.5.0" },
  rules,
  configs: { recommended: {}, recommendedTypeChecked: {} },
};

plugin.configs.recommended = {
  name: "reasoned-absence/recommended",
  plugins: { "reasoned-absence": plugin },
  rules: {
    "reasoned-absence/no-catch-all-in-policy": "error",
    // Lists no modules by default: add yours with { modules: [...] }.
    "reasoned-absence/no-unchecked-import": "error",
  },
};

/** Adds the rules that use type information. Requires parserOptions.projectService. */
plugin.configs.recommendedTypeChecked = {
  name: "reasoned-absence/recommended-type-checked",
  plugins: { "reasoned-absence": plugin },
  rules: {
    ...plugin.configs.recommended.rules,
    "reasoned-absence/no-absent-cast": "error",
    "reasoned-absence/no-absent-in-string": "error",
    "reasoned-absence/no-absent-in-unknown": "error",
    "reasoned-absence/no-presence-check-on-absent": "error",
  },
};

export default plugin;
