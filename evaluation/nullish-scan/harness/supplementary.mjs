// Supplementary check, NOT part of the pre-registered analysis (see ../RESULTS.md):
// typescript-eslint's opt-in no-unsafe-type-assertion, which PLAN.md assumed was in
// strictTypeChecked but is not. How many no-absent-cast alarms does it report on the same line?
import { readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";

const here = import.meta.dirname;
const raw = JSON.parse(readFileSync(join(here, "..", "results", "raw.json"), "utf8"));
const out = [];
for (const p of raw.projects) {
  const casts = p.run_a.filter((m) => m.rule === "reasoned-absence/no-absent-cast");
  if (!casts.length) continue;
  const dir = join(here, "work", p.project);
  const tsconfig = join(dir, "tsconfig.scan.json");
  const files = [...new Set(casts.map((m) => m.file))];
  const eslint = new ESLint({ cwd: dir, overrideConfigFile: true, errorOnUnmatchedPattern: false, overrideConfig: [{
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: { parser: tseslint.parser, parserOptions: { project: tsconfig, tsconfigRootDir: dir } },
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: { "@typescript-eslint/no-unsafe-type-assertion": "error" },
  }] });
  const hits = new Set();
  for (const r of await eslint.lintFiles(files))
    for (const m of r.messages) if (m.ruleId) hits.add(`${relative(dir, r.filePath)}:${m.line}`);
  for (const c of casts) out.push({ project: p.project, file: c.file, line: c.line, also_no_unsafe_type_assertion: hits.has(`${c.file}:${c.line}`) });
}
writeFileSync(join(here, "..", "results", "supplementary-no-unsafe-type-assertion.json"), JSON.stringify(out, null, 1));
console.log(`no-absent-cast alarms also reported by no-unsafe-type-assertion: ${out.filter((x) => x.also_no_unsafe_type_assertion).length} of ${out.length}`);
for (const x of out.filter((x) => x.project === "zustand")) console.log(x);
