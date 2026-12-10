import { test } from "node:test";
import assert from "node:assert/strict";
import { AbsenceError } from "../src/index.js";
import { ACCEPTED } from "./accepted.js";
import { type App, type Env, newLife, scenarios } from "./world.js";

type Outcome = "ok" | "stop" | "crash";

function runOne(fn: (env: Env) => unknown, env: Env): { outcome: Outcome; detail: string } {
  try {
    const v = fn(env);
    return { outcome: "ok", detail: String(v) };
  } catch (e) {
    if (e instanceof AbsenceError) return { outcome: "stop", detail: e.message };
    return { outcome: "crash", detail: String(e) };
  }
}

const envs = scenarios();
const summary: Record<string, Record<Outcome, number>> = {};
const samples: Record<string, string[]> = {};

for (const [id, fn] of Object.entries(ACCEPTED)) {
  test(`${id}: never crashes in any of ${envs.length} scenarios`, () => {
    const counts: Record<Outcome, number> = { ok: 0, stop: 0, crash: 0 };
    const seen = new Set<string>();
    for (const env of envs) {
      const r = runOne(fn, env);
      counts[r.outcome]++;
      if (r.outcome !== "ok" || r.detail.startsWith("absent(")) seen.add(`${r.outcome}: ${r.detail}`);
      assert.notEqual(r.outcome, "crash", `${id} crashed: ${r.detail}`);
    }
    summary[id] = counts;
    samples[id] = [...seen].slice(0, 3);
  });
}

test("P06: reading configuration before its phase fails early with a clear message (run time)", () => {
  const env = envs[0]!;
  const life = newLife();
  const app: App = { db: life.pending("database connection") };
  life.expect(app, "db", "Startup", "App");
  assert.throws(
    () => life.get(app, "db").url,
    (e: unknown) => e instanceof AbsenceError && /App\.db read during Construct, before Startup sets it/.test(e.message),
  );
  void env;
});

test("P07: a startup that never sets db is caught at the phase boundary", () => {
  const env = envs.find((e) => !e.startupSetsDb)!;
  const r = runOne(ACCEPTED.P07!, env);
  assert.equal(r.outcome, "stop");
  assert.match(r.detail, /App\.db was never set during Startup/);
  assert.match(r.detail, /absent\(Pending\)/);
});

test("P08: propagated absences keep their full origin", () => {
  const env = envs.find((e) => !e.network)!;
  const r = runOne(ACCEPTED.P08!, env);
  assert.equal(r.outcome, "ok");
  assert.match(r.detail, /absent\(Unavailable\)/);
  assert.match(r.detail, /profile service timed out/);
  assert.match(r.detail, /propagated by showCity/);
});

test("summary", () => {
  const lines = Object.entries(summary).map(
    ([id, c]) => `${id.padEnd(5)} ok=${String(c.ok).padStart(2)} stop=${String(c.stop).padStart(2)} crash=${c.crash}  ${samples[id]?.[0] ?? ""}`,
  );
  console.log("\n" + lines.join("\n"));
  const crashes = Object.values(summary).reduce((n, c) => n + c.crash, 0);
  assert.equal(crashes, 0);
});
