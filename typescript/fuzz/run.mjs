// Runs the generated programs. Usage: node fuzz/run.mjs <tsc-output-file>
// Accepted = the TypeScript compiler reported no error inside the function.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const meta = JSON.parse(readFileSync(join(here, "meta.json"), "utf8"));
const tscOut = readFileSync(process.argv[2], "utf8");

const errorLines = [];
const codes = {};
for (const m of tscOut.matchAll(/generated\.ts\((\d+),\d+\): error (TS\d+)/g)) {
  errorLines.push(Number(m[1]));
  codes[m[2]] = (codes[m[2]] ?? 0) + 1;
}
const owner = (line) => Object.entries(meta).find(([, v]) => line >= v.start && line <= v.end)?.[0];
const rejected = new Set(errorLines.map(owner).filter(Boolean));
const strayErrors = errorLines.filter((l) => !owner(l)).length;

const gen = await import(join(here, "../build/fuzz/generated.js"));
const { AbsenceError, isAbsent } = await import(join(here, "../build/src/index.js"));
const { scenarios } = await import(join(here, "../build/test/world.js"));

const tables = [
  { 1: ["Asha", "Pune", "asha@example.com"], 2: ["Ravi", null, "WITHHELD"] },
  { 1: ["Asha", null, "WITHHELD"], 2: ["Ravi", "Chennai", "ravi@example.com"] },
];
const envs = [];
for (const users of tables)
  for (const e of scenarios()) if (e.listLen === 1 && e.hasManager && e.startupSetsDb) envs.push({ ...e, users });

function judge(name, env) {
  const declared = meta[name].declared;
  try {
    const v = gen[name](env);
    if (typeof v === "string") return "ok";
    if (isAbsent(v) && declared.includes(v.reason)) return "ok-absent";
    return `bad-result:${isAbsent(v) ? v.explain() : String(v)}`;
  } catch (e) {
    if (e instanceof AbsenceError) return "stop";
    return `crash:${e}`;
  }
}

const stats = {
  programs: Object.keys(meta).length,
  accepted: 0,
  rejected: rejected.size,
  scenarios_each: envs.length,
  accepted_runs: 0,
  accepted_misbehaved: 0,
  accepted_stops: 0,
  rejected_that_misbehave: 0,
  rejected_never_misbehaved: 0,
  stray_errors_outside_programs: strayErrors,
  error_codes: codes,
  examples: [],
};

for (const name of Object.keys(meta)) {
  if (rejected.has(name)) {
    const bad = envs.some((env) => {
      const r = judge(name, env);
      return r.startsWith("crash") || r.startsWith("bad");
    });
    stats[bad ? "rejected_that_misbehave" : "rejected_never_misbehaved"]++;
    continue;
  }
  stats.accepted++;
  for (const env of envs) {
    stats.accepted_runs++;
    const r = judge(name, env);
    if (r === "stop") stats.accepted_stops++;
    if (r.startsWith("crash") || r.startsWith("bad")) {
      stats.accepted_misbehaved++;
      if (stats.examples.length < 5) stats.examples.push(`${name}: ${r}`);
    }
  }
}
writeFileSync(join(here, "results.json"), JSON.stringify(stats, null, 2));
console.log(JSON.stringify(stats, null, 2));
