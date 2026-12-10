// Runs every tool on every case and writes results.json.
// Usage: node evaluate.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const root = import.meta.dirname;
const casesDir = join(root, "cases");
const cases = readdirSync(casesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(casesDir, d.name, "case.json")))
  .map((d) => d.name)
  .sort();

function run(cmd, args) {
  try {
    return execFileSync(cmd, args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    return (e.stdout ?? "") + (e.stderr ?? "");
  }
}

/** tsc diagnostics as { file, line, code, message } */
function tsc(project) {
  const out = run("npx", ["tsc", "-p", project, "--pretty", "false"]);
  const diags = [];
  for (const m of out.matchAll(/^(cases\/[^(]+)\((\d+),(\d+)\): error (TS\d+): (.*)$/gm)) {
    diags.push({ file: m[1], line: Number(m[2]), code: m[4], message: m[5] });
  }
  return diags;
}

function eslint() {
  const out = run("npx", ["eslint", "--format", "json", "cases"]);
  const start = out.indexOf("[");
  const results = JSON.parse(out.slice(start));
  const diags = [];
  for (const r of results) {
    for (const m of r.messages) {
      diags.push({
        file: relative(root, r.filePath),
        line: m.line,
        code: m.ruleId ?? "eslint",
        message: m.message,
      });
    }
  }
  return diags;
}

const markedLines = (file, marker) =>
  readFileSync(join(root, file), "utf8").split("\n").flatMap((l, i) => (l.includes(marker) ? [i + 1] : []));
const bugLines = (file) => {
  const lines = readFileSync(join(root, file), "utf8").split("\n");
  return lines.flatMap((l, i) => (/\/\/ BUG\b/.test(l) ? [i + 1] : []));
};

const strict = tsc("tsconfig.strict.json");
const strictest = tsc("tsconfig.strictest.json");
const lint = eslint();

const results = [];
for (const name of cases) {
  const meta = JSON.parse(readFileSync(join(casesDir, name, "case.json"), "utf8"));
  const before = `cases/${name}/before.ts`;
  const ra = `cases/${name}/ra.ts`;
  const bBug = bugLines(before);
  const rBug = bugLines(ra);
  const at = (diags, file, lines) => diags.filter((d) => d.file === file && lines.includes(d.line));
  const others = (diags, file, lines) => diags.filter((d) => d.file === file && !lines.includes(d.line));

  const raLintOwn = lint.filter((d) => d.file === ra);
  const beforeLint = lint.filter((d) => d.file === before);
  results.push({
    id: meta.id,
    name,
    project: meta.project,
    commit: meta.commit,
    title: meta.title,
    absence_kind: meta.absence_kind,
    before_compiles_under_strict: strict.filter((d) => d.file === before).length === 0,
    ts_strict: at(strict, before, bBug).length > 0,
    ts_strictest: at(strictest, before, bBug),
    ts_eslint_strict: at(beforeLint, before, bBug),
    ra_strict_at_bug: [...at(strict, ra, rBug), ...at(raLintOwn, ra, rBug)],
    ra_strictest_at_bug: at(strictest, ra, rBug),
    ra_other_sites: [...others(strict, ra, rBug), ...others(raLintOwn, ra, rBug)],
    before_other_eslint: others(beforeLint, before, bBug).length,
    ra_migration_sites: markedLines(ra, "// MIGRATION").length,
    ra_rule3_only: meta.ra_rule3_only ?? false,
    lines_changed: Number(run("bash", ["-c", `diff ${before} ${ra} | grep -c '^[<>]' || true`]).trim()) || 0,
  });
}

writeFileSync(join(root, "results.json"), JSON.stringify(results, null, 2));
const yes = (x) => (Array.isArray(x) ? (x.length > 0 ? "yes" : "-") : x ? "yes" : "-");
console.log("id   compiles  TSstrict  TSstrictest  tsESLint  RA(strict+lint)  RA+strictest  other  migration  diff");
for (const r of results) {
  console.log(
    [r.id.padEnd(4), String(r.before_compiles_under_strict).padEnd(9), yes(r.ts_strict).padEnd(9), yes(r.ts_strictest).padEnd(12),
     yes(r.ts_eslint_strict).padEnd(9), yes(r.ra_strict_at_bug).padEnd(16), yes(r.ra_strictest_at_bug).padEnd(13), String(r.ra_other_sites.length).padEnd(6), String(r.ra_migration_sites).padEnd(10), r.lines_changed].join(" "),
  );
}
