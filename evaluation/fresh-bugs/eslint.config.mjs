import tseslint from "typescript-eslint";
import reasonedAbsence from "reasoned-absence/eslint";

// Fixed in PROTOCOL.md before any bug was seen.
export default [
  // Baseline: typescript-eslint's strictest preset, on the original (before) code.
  ...tseslint.configs.strictTypeChecked.map((c) => ({ ...c, files: ["cases/**/before.ts"] })),
  {
    files: ["cases/**/before.ts"],
    languageOptions: { parserOptions: { project: "./tsconfig.strict.json", tsconfigRootDir: import.meta.dirname } },
  },
  // Reasoned Absence 0.4.0: its type-aware recommended config on the converted code.
  {
    files: ["cases/**/ra.ts"],
    languageOptions: { parser: tseslint.parser, parserOptions: { project: "./tsconfig.strict.json", tsconfigRootDir: import.meta.dirname } },
    ...reasonedAbsence.configs.recommendedTypeChecked,
  },
  {
    files: ["cases/**/ra.ts"],
    rules: {
      "reasoned-absence/no-unchecked-import": ["error", {
        modules: ["unchecked/*"],
        globals: ["navigator", "window", "document", "location", "localStorage", "sessionStorage", "process", "globalThis"],
      }],
    },
  },
];
