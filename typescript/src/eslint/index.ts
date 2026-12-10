/**
 * Lint rules for reasoned-absence. Use with ESLint 9 or later (flat config):
 *
 *     import reasonedAbsence from "reasoned-absence/eslint";
 *     export default [
 *       reasonedAbsence.configs.recommended,
 *       { rules: { "reasoned-absence/no-unchecked-import": ["error", { modules: ["legacy-lib"] }] } },
 *     ];
 */
import type { ESLint, Linter, Rule } from "eslint";
import noCatchAllInPolicy from "./no-catch-all-in-policy.js";
import noUncheckedImport from "./no-unchecked-import.js";

export const rules: Record<string, Rule.RuleModule> = {
  "no-unchecked-import": noUncheckedImport,
  "no-catch-all-in-policy": noCatchAllInPolicy,
};

const plugin: ESLint.Plugin & { configs: { recommended: Linter.Config } } = {
  meta: { name: "reasoned-absence/eslint", version: "0.3.0" },
  rules,
  configs: { recommended: {} },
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

export default plugin;
