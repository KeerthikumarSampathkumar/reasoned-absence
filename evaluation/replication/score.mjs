// Scores conversions made with the blind replication kit, using the same tools and settings as
// the fresh-bug study (reasoned-absence 0.4.0, its type-aware rules, the fixed globals list).
//
//   node score.mjs <returned-kit-folder>     score a replicator's ra.ts files
//   node score.mjs --reference               score the author's own conversions, for comparison
//
// For each case, the original before.ts (with its // BUG markers) and case.json are copied into
// work/, next to the ra.ts being scored. The bug markers are placed in ra.ts automatically when
// the marked line appears there unchanged exactly once; otherwise the case is listed as needing a
// marker by hand (add `// BUG` to the line in the returned ra.ts and run again). Markers already
// present in a returned ra.ts are respected.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const here = import.meta.dirname;
const evalDir = join(here, "..");
const harness = join(evalDir, "fresh-bugs");
const work = join(here, "work");
const manifest = JSON.parse(readFileSync(join(here, "manifest.json"), "utf8")).cases;

const arg = process.argv[2];
if (!arg) {
  console.error("usage: node score.mjs <returned-kit-folder> | --reference");
  process.exit(2);
}
const reference = arg === "--reference";

// Fresh harness: the fresh-bug study's configuration and pinned dependencies.
rmSync(join(work, "cases"), { recursive: true, force: true });
mkdirSync(join(work, "cases"), { recursive: true });
for (const f of ["package.json", "package-lock.json", "tsconfig.strict.json", "tsconfig.strictest.json", "eslint.config.mjs", "evaluate.mjs"]) {
  cpSync(join(harness, f), join(work, f));
}
if (!existsSync(join(work, "node_modules"))) {
  execFileSync("npm", ["ci", "--no-audit", "--no-fund"], { cwd: work, stdio: "inherit" });
}

const code = (line) => line.replace(/\s*\/\/.*$/, "").trim();
// Similarity of two lines: shared character bigrams (Dice coefficient).
const bigrams = (t) => {
  const m = new Map();
  for (let i = 0; i < t.length - 1; i++) m.set(t.slice(i, i + 2), (m.get(t.slice(i, i + 2)) ?? 0) + 1);
  return m;
};
const similarity = (a, b) => {
  const x = bigrams(a), y = bigrams(b);
  let shared = 0;
  for (const [g, n] of x) shared += Math.min(n, y.get(g) ?? 0);
  const total = Math.max(1, a.length - 1 + b.length - 1);
  return (2 * shared) / total;
};
const manual = [];
const fuzzy = [];
const unplaced = new Set();
const skipped = [];
for (const [kid, orig] of Object.entries(manifest)) {
  const origDir = join(evalDir, orig);
  const raSrc = reference ? join(origDir, "ra.ts") : join(arg, "cases", kid, "ra.ts");
  if (!existsSync(raSrc)) {
    skipped.push(kid);
    continue;
  }
  const dest = join(work, "cases", `${kid}-${orig.split("/").pop()}`);
  mkdirSync(dest, { recursive: true });
  cpSync(join(origDir, "before.ts"), join(dest, "before.ts"));
  cpSync(join(origDir, "case.json"), join(dest, "case.json"));

  const ra = readFileSync(raSrc, "utf8").split("\n");
  if (!ra.some((l) => /\/\/ BUG\b/.test(l))) {
    const marked = readFileSync(join(origDir, "before.ts"), "utf8").split("\n").filter((l) => /\/\/ BUG\b/.test(l));
    for (const line of marked) {
      const target = code(line);
      const hits = ra.flatMap((l, i) => (code(l) === target ? [i] : []));
      if (hits.length === 1) {
        ra[hits[0]] += " // BUG";
        continue;
      }
      // Not found unchanged (conversion edited the line): take the closest line, if clearly so.
      const scored = ra.map((l, i) => ({ i, s: hits.length > 1 && !hits.includes(i) ? 0 : similarity(code(l), target) }))
        .sort((a, b) => b.s - a.s);
      if (scored[0].s >= 0.6 && scored[0].s - (scored[1]?.s ?? 0) >= 0.1) {
        ra[scored[0].i] += " // BUG";
        fuzzy.push(`${kid}: line ${scored[0].i + 1} (similarity ${scored[0].s.toFixed(2)}): ${code(ra[scored[0].i]).slice(0, 70)}`);
      } else {
        manual.push(`${kid}: "${target.slice(0, 70)}" found ${hits.length} times`);
        unplaced.add(kid);
      }
    }
  }
  writeFileSync(join(dest, "ra.ts"), ra.join("\n"));
}

execFileSync("node", ["evaluate.mjs"], { cwd: work, stdio: "ignore" });
const results = JSON.parse(readFileSync(join(work, "results.json"), "utf8"));

const rows = results.map((r) => {
  const raLines = readFileSync(join(work, "cases", r.name, "ra.ts"), "utf8").split("\n");
  const markerPlaced = raLines.some((l) => /\/\/ BUG\b/.test(l));
  const migrationAtBug = raLines.some((l) => /\/\/ BUG\b/.test(l) && l.includes("// MIGRATION"));
  const bugAt = raLines.flatMap((l, i) => (/\/\/ BUG\b/.test(l) ? [i + 1] : []));
  // Diagnostics up to 3 lines above a bug line: the studies credit the line where the marked
  // expression starts, which needs a look by hand for expressions that span several lines.
  const near = r.ra_other_sites
    .filter((d) => bugAt.some((b) => d.line < b && b - d.line <= 3))
    .map((d) => `${d.code} on line ${d.line}`);
  const meta = JSON.parse(readFileSync(join(work, "cases", r.name, "case.json"), "utf8"));
  return {
    case: r.name.slice(0, 3),
    original: r.name.slice(4),
    compiles_before: r.before_compiles_under_strict,
    marker_placed: markerPlaced,
    ra_caught: markerPlaced && !unplaced.has(r.name.slice(0, 3)) ? r.ra_strict_at_bug.length > 0 || migrationAtBug : null,
    ra_caught_how: [...new Set(r.ra_strict_at_bug.map((d) => d.code))].concat(migrationAtBug ? ["migration at bug line"] : []),
    discipline_only: !!meta.ra_rule3_only,
    check_by_hand: near,
    ra_other_sites: r.ra_other_sites.length,
    migration_sites: r.ra_migration_sites,
    lines_changed: r.lines_changed,
  };
});

const out = reference ? "reference.json" : "replication.json";
writeFileSync(join(here, out), JSON.stringify(rows, null, 1));
console.log("case  original                          caught  how");
for (const r of rows) {
  const caught = r.ra_caught === null ? "marker?" : r.ra_caught ? (r.discipline_only ? "yes (d)" : "yes") : r.check_by_hand.length ? "check" : "-";
  const how = r.ra_caught_how.concat(r.check_by_hand.length && !r.ra_caught ? [`near: ${r.check_by_hand.join("; ")}`] : []);
  console.log(`${r.case}   ${r.original.padEnd(32)}  ${caught.padEnd(7)}  ${how.join(", ")}`);
}
const scored = rows.filter((r) => r.ra_caught !== null);
console.log(`\ncaught ${scored.filter((r) => r.ra_caught).length} of ${scored.length} scored cases` +
  ` ((d) = relies on the adapter convention, rule 3); ${scored.filter((r) => !r.ra_caught && r.check_by_hand.length).length} to check by hand; written to ${out}`);
if (fuzzy.length) console.log("\nMarkers placed by closest match. Check each is the bug line:\n  " + fuzzy.join("\n  "));
if (manual.length) console.log("\nPlace these markers by hand, then run again:\n  " + manual.join("\n  "));
if (skipped.length) console.log(`\nNo ra.ts for: ${skipped.join(", ")}`);
