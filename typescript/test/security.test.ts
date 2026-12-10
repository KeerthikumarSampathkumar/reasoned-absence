import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Absent,
  AbsenceError,
  PolicyError,
  absent,
  decode,
  encode,
  isAbsent,
  match,
  validatePolicy,
  withPolicy,
} from "../src/index.js";

const rejects = (name: string, policy: unknown, pattern: RegExp) =>
  test(`policy: ${name} is rejected`, () => {
    assert.throws(() => validatePolicy(policy), (e: unknown) => e instanceof PolicyError && pattern.test(e.message));
  });

// ---- policies are data, never code ----------------------------------------
test("policy: a valid policy is accepted and frozen", () => {
  const p = validatePolicy({ NotFound: { action: "fail", message: "404" } });
  assert.ok(Object.isFrozen(p));
  assert.ok(Object.isFrozen(p.NotFound));
});
rejects("an action that runs a command", { NotFound: { action: "exec", code: "require('child_process')" } }, /not allowed/);
rejects("an action that loads a module", { Failed: { action: "import", module: "malware" } }, /not allowed/);
rejects("a function as a default value", { NotFound: { action: "default", value: () => "x" } }, /literal/);
rejects("an object as a default value", { NotFound: { action: "default", value: { toString: "evil" } } }, /literal/);
rejects("an extra hidden key on a valid action", { NotFound: { action: "default", value: "x", callback: "steal()" } }, /unexpected key/);
rejects("an unknown reason", { Root: { action: "propagate" } }, /unknown absence reason/);
rejects("an oversized message", { NotFound: { action: "fail", message: "A".repeat(10_000) } }, /longer than/);
rejects("a getter that could run code when read", Object.defineProperty({}, "NotFound", { get: () => ({ action: "propagate" }), enumerable: true }), /getter/);
rejects("a rule with a getter", { NotFound: Object.defineProperty({ action: "fail" }, "message", { get: () => "x", enumerable: true }) }, /getter/);
rejects("a class instance instead of a plain object", new (class P { NotFound = { action: "propagate" }; })(), /plain object/);
rejects("a symbol key", { [Symbol("x")]: { action: "propagate" } }, /unknown absence reason/);
rejects("an infinite number", { NotFound: { action: "default", value: Infinity } }, /finite/);

test("policy: changing a policy object after withPolicy has no effect", () => {
  const policy: Record<string, unknown> = { NotFound: { action: "fail", message: "404" } };
  const f = withPolicy("f", policy as { NotFound: { action: "fail"; message: "404" } }, (use, v: string | Absent<"NotFound">) => use(v));
  (policy.NotFound as Record<string, unknown>).action = "default";
  (policy.NotFound as Record<string, unknown>).value = "swapped";
  assert.throws(() => f(absent("NotFound")), (e: unknown) => e instanceof AbsenceError && /404/.test(e.message));
});

test("policy: withPolicy refuses an invalid policy loaded at run time", () => {
  const fromConfig = JSON.parse('{"NotFound":{"action":"exec","code":"rm -rf /"}}');
  assert.throws(() => withPolicy("cfg", fromConfig, (use, v: string) => use(v)), PolicyError);
});

// ---- absences cannot be forged or tampered with ----------------------------
test("absent: values are frozen and cannot be changed", () => {
  const a = absent("Withheld", "hidden");
  assert.ok(Object.isFrozen(a));
  assert.ok(Object.isFrozen(a.origin));
  assert.throws(() => {
    (a as unknown as { reason: string }).reason = "NotFound";
  }, TypeError);
});

test("absent: an unknown reason cannot be constructed", () => {
  assert.throws(() => new Absent("Root" as never, "", []), TypeError);
});

test("absent: a look-alike plain object is not treated as an absence", () => {
  const fake = { reason: "NotFound", message: "x", origin: [] };
  assert.equal(isAbsent(fake), false);
});

test("absent: very long messages are truncated", () => {
  assert.equal(absent("Failed", "x".repeat(100_000)).message.length, 500);
});

// ---- JSON keeps the reason, safely -----------------------------------------
test("json: a reason survives a round trip between services", () => {
  const out = decode<{ email: string | Absent<"Withheld"> }>(encode({ email: absent("Withheld", "private") }));
  assert.ok(isAbsent(out.email));
  assert.equal(match(out.email, { present: (e) => e, Withheld: (a) => a.reason }), "Withheld");
});

test("json: an unrecognised reason becomes Unknown, not trusted", () => {
  const out = decode<{ v: Absent }>('{"v":{"$absent":"Admin","message":"x"}}');
  assert.equal(out.v.reason, "Unknown");
  assert.match(out.v.explain(), /unrecognised reason/);
});

test("json: objects with extra keys are left alone", () => {
  const out = decode<{ v: Record<string, unknown> }>('{"v":{"$absent":"NotFound","admin":true}}');
  assert.equal(isAbsent(out.v), false);
});

test("json: decoding cannot pollute Object.prototype", () => {
  decode('{"__proto__":{"polluted":true},"a":{"$absent":"NotFound","__proto__":{"polluted":true}}}');
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

test("json: an oversized message from another service is truncated", () => {
  const out = decode<{ v: Absent }>(JSON.stringify({ v: { $absent: "Failed", message: "y".repeat(50_000) } }));
  assert.equal(out.v.message.length, 500);
});
