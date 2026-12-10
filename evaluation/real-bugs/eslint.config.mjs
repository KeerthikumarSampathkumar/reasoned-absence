import tseslint from "typescript-eslint";
import reasonedAbsence from "reasoned-absence/eslint";

export default [
  // Baseline: typescript-eslint's strictest preset, on the original (before) code.
  ...tseslint.configs.strictTypeChecked.map((c) => ({ ...c, files: ["cases/**/before.ts"] })),
  {
    files: ["cases/**/before.ts"],
    languageOptions: { parserOptions: { project: "./tsconfig.strict.json", tsconfigRootDir: import.meta.dirname } },
  },
  // Reasoned Absence: only its own lint rules on the converted code (plus TypeScript itself).
  {
    files: ["cases/**/ra.ts"],
    languageOptions: { parser: tseslint.parser },
    ...reasonedAbsence.configs.recommended,
  },
  {
    files: ["cases/**/ra.ts"],
    rules: { "reasoned-absence/no-unchecked-import": ["error", { modules: ["unchecked/*"] }] },
  },
];
