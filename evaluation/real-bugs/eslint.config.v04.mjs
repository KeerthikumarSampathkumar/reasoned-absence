import tseslint from "typescript-eslint";
import reasonedAbsence from "reasoned-absence/eslint";

// Version 0.4 re-run (install reasoned-absence@0.4.0, then: npx eslint -c eslint.config.v04.mjs cases): the same baseline for before.ts; for ra.ts, the type-aware
// recommended config plus the unchecked modules and the `navigator` global.
export default [
  ...tseslint.configs.strictTypeChecked.map((c) => ({ ...c, files: ["cases/**/before.ts"] })),
  {
    files: ["cases/**/before.ts"],
    languageOptions: { parserOptions: { project: "./tsconfig.strict.json", tsconfigRootDir: import.meta.dirname } },
  },
  {
    files: ["cases/**/ra.ts"],
    languageOptions: { parser: tseslint.parser, parserOptions: { project: "./tsconfig.strict.json", tsconfigRootDir: import.meta.dirname } },
    ...reasonedAbsence.configs.recommendedTypeChecked,
  },
  {
    files: ["cases/**/ra.ts"],
    rules: { "reasoned-absence/no-unchecked-import": ["error", { modules: ["unchecked/*"], globals: ["navigator"] }] },
  },
];
