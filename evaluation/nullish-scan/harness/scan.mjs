// Runs the pre-registered nullish-mode scan (../PLAN.md, sections 3 and 4).
//
//   npm ci && node scan.mjs
//
// For each project in ../projects.json: fetch the pinned commit into work/, select the source
// files with the same filter used when the projects were pinned, write one tsconfig with the
// fixed setup, count unresolved imports (TS2307), then run
//   A: reasoned-absence 0.6.0's three rules with { nullish: true }
//   B: typescript-eslint strictTypeChecked (all rules)
// on the same files. Writes ../results/raw.json.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import reasonedAbsence from "reasoned-absence/eslint";
import ts from "typescript";

const here = import.meta.dirname;
const work = join(here, "work");
const outDir = join(here, "..", "results");
const { projects } = JSON.parse(readFileSync(join(here, "..", "projects.json"), "utf8"));
mkdirSync(work, { recursive: true });
mkdirSync(outDir, { recursive: true });

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const keep = (f) =>
  (f.endsWith(".ts") || f.endsWith(".tsx")) &&
  // ".test-" and ".spec-" added by Amendment 1 (PLAN.md): remeda's type tests (*.test-d.ts) and
  // property tests (*.test-prop.ts) slipped through the original filter.
  ![".test.", ".spec.", ".test-", ".spec-", "__tests__", "/test/", "/tests/", ".d.ts", "bench"].some((x) => f.includes(x));

const RULES_A = ["no-absent-cast", "no-absent-in-string", "no-absent-in-unknown"];
const results = [];

for (const p of projects) {
  const name = p.repo.split("/")[1];
  const dir = join(work, name);
  if (!existsSync(dir)) {
    mkdirSync(dir);
    git(dir, "init", "-q");
    git(dir, "fetch", "-q", "--depth", "1", `https://github.com/${p.repo}.git`, p.commit);
    git(dir, "checkout", "-q", "FETCH_HEAD");
  }
  if (git(dir, "rev-parse", "HEAD") !== p.commit) throw new Error(`${name}: wrong commit`);
  const files = git(dir, "ls-files", p.source).split("\n").filter(keep);

  const tsconfig = join(dir, "tsconfig.scan.json");
  writeFileSync(tsconfig, JSON.stringify({
    compilerOptions: {
      strict: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx",
      lib: ["ES2022", "DOM", "DOM.Iterable"], types: ["node"], typeRoots: [join(here, "node_modules", "@types")],
      skipLibCheck: true, noEmit: true, allowImportingTsExtensions: true,
    },
    files,
  }, null, 1));

  // Data quality: unresolved imports become any for both tools.
  const parsed = ts.getParsedCommandLineOfConfigFile(tsconfig, {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const unresolved = ts.getPreEmitDiagnostics(program).filter((d) => d.code === 2307).length;

  const languageOptions = { parser: tseslint.parser, parserOptions: { project: tsconfig, tsconfigRootDir: dir } };
  const lint = async (config) => {
    const eslint = new ESLint({ cwd: dir, overrideConfigFile: true, overrideConfig: config, errorOnUnmatchedPattern: false });
    const out = [];
    for (const r of await eslint.lintFiles(files)) {
      for (const m of r.messages) {
        if (!m.ruleId) continue; // parse errors are counted separately
        out.push({ file: relative(dir, r.filePath), line: m.line, column: m.column, rule: m.ruleId, message: m.message });
      }
    }
    return out;
  };
  const a = await lint([{
    files: ["**/*.ts", "**/*.tsx"], languageOptions,
    plugins: { "reasoned-absence": reasonedAbsence },
    rules: Object.fromEntries(RULES_A.map((r) => [`reasoned-absence/${r}`, ["error", { nullish: true }]])),
  }]);
  const b = await lint([
    ...tseslint.configs.strictTypeChecked.map((c) => ({ ...c, files: ["**/*.ts", "**/*.tsx"] })),
    { files: ["**/*.ts", "**/*.tsx"], languageOptions },
  ]);
  results.push({ project: name, repo: p.repo, commit: p.commit, files: files.length, nonblank_lines: p.nonblank_lines, unresolved_imports: unresolved, run_a: a, run_b: b });
  console.log(`${name.padEnd(11)} files ${String(files.length).padStart(3)}  unresolved ${String(unresolved).padStart(3)}  A ${String(a.length).padStart(4)}  B ${String(b.length).padStart(5)}`);
}

writeFileSync(join(outDir, "raw.json"), JSON.stringify({ tools: {
  "reasoned-absence": "0.6.0", typescript: ts.version, eslint: ESLint.version, "typescript-eslint": "8.75.0",
}, projects: results }, null, 1));
console.log("written to ../results/raw.json");
