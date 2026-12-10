import { type Reason, REASONS, isReason } from "./reasons.js";
import { Absent, AbsenceError, type PresentOf, type ReasonsOf, isAbsent } from "./absent.js";

/**
 * Boundary policies are data, never code. Each rule is one of three
 * fixed actions with literal values, so a policy (even one loaded from a
 * JSON config file) cannot run commands, load code or reach the network.
 */
export type DefaultRule = { readonly action: "default"; readonly value: string | number | boolean | null };
export type PropagateRule = { readonly action: "propagate" };
export type FailRule = { readonly action: "fail"; readonly message: string };
export type Rule = DefaultRule | PropagateRule | FailRule;
export type Policy = { readonly [K in Reason]?: Rule };

export const MAX_TEXT = 200;
const ALLOWED_KEYS: Record<Rule["action"], readonly string[]> = {
  default: ["action", "value"],
  propagate: ["action"],
  fail: ["action", "message"],
};

export class PolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PolicyError";
  }
}

function isPlainObject(x: unknown): x is Record<string, unknown> {
  if (typeof x !== "object" || x === null || Array.isArray(x)) return false;
  const proto = Object.getPrototypeOf(x);
  return proto === Object.prototype || proto === null;
}

/**
 * Check that a policy is well formed and return a frozen copy.
 * Throws PolicyError on anything other than the allowed shapes.
 */
export function validatePolicy(policy: unknown): Policy {
  if (!isPlainObject(policy)) throw new PolicyError("policy must be a plain object of reason -> rule");
  const keys = Reflect.ownKeys(policy);
  if (keys.length > REASONS.length) throw new PolicyError(`policy has more than ${REASONS.length} rules`);
  const out: Record<string, Rule> = Object.create(null);
  for (const key of keys) {
    if (typeof key !== "string" || !isReason(key)) throw new PolicyError(`unknown absence reason ${String(key)}`);
    const desc: PropertyDescriptor = Object.getOwnPropertyDescriptor(policy, key)!;
    if (!("value" in desc)) throw new PolicyError(`rule for ${key} must be a plain value, not a getter`);
    const rule: unknown = desc.value;
    if (!isPlainObject(rule)) throw new PolicyError(`rule for ${key} must be a plain object with an 'action'`);
    const action: unknown = rule.action;
    if (action !== "default" && action !== "propagate" && action !== "fail") {
      throw new PolicyError(`action ${JSON.stringify(action)} for ${key} is not allowed; allowed: default, fail, propagate`);
    }
    const allowed: readonly string[] = ALLOWED_KEYS[action];
    const ruleKeys: (string | symbol)[] = Reflect.ownKeys(rule);
    for (const k of ruleKeys) {
      if (typeof k !== "string" || !allowed.includes(k)) throw new PolicyError(`rule for ${key} has unexpected key ${String(k)}`);
      if (!("value" in Object.getOwnPropertyDescriptor(rule, k)!)) throw new PolicyError(`rule for ${key} uses a getter`);
    }
    for (const k of allowed) if (!(k in rule)) throw new PolicyError(`rule for ${key} is missing '${k}'`);
    if (action === "default") {
      const v = rule.value;
      const ok = v === null || typeof v === "number" || typeof v === "boolean" || typeof v === "string";
      if (!ok) throw new PolicyError(`${key}.value must be a string, number, boolean or null literal`);
      if (typeof v === "string" && v.length > MAX_TEXT) throw new PolicyError(`${key}.value is longer than ${MAX_TEXT} characters`);
      if (typeof v === "number" && !Number.isFinite(v)) throw new PolicyError(`${key}.value must be a finite number`);
      out[key] = Object.freeze({ action, value: v as DefaultRule["value"] });
    } else if (action === "fail") {
      const m = rule.message;
      if (typeof m !== "string") throw new PolicyError(`${key}.message must be a string literal`);
      if (m.length > MAX_TEXT) throw new PolicyError(`${key}.message is longer than ${MAX_TEXT} characters`);
      out[key] = Object.freeze({ action, message: m });
    } else {
      out[key] = Object.freeze({ action });
    }
  }
  return Object.freeze(out) as Policy;
}

// ---- types that let TypeScript check coverage ----------------------------

/** Reasons whose rule is `propagate`: these are added to the return type. */
export type Propagated<P> = {
  [K in keyof P & Reason]: P[K] extends PropagateRule ? K : never;
}[keyof P & Reason];

/** The literal default values a policy may substitute for reasons R. */
export type DefaultOf<P, R> = {
  [K in R & keyof P]: P[K] extends { action: "default"; value: infer D } ? D : never;
}[R & keyof P];

/** Reasons of V that the policy does not cover. */
export type Uncovered<V, P> = Exclude<ReasonsOf<V>, keyof P>;

/** Makes a call fail to compile, naming the reasons a policy must add. */
export type CoverageCheck<V, P> = [Uncovered<V, P>] extends [never]
  ? unknown
  : { readonly "add a boundary policy for": Uncovered<V, P> };

/** The `use` function handed to code inside a policy boundary. */
export interface Use<P> {
  /** Unwrap a value; absences are handled by the boundary policy. */
  <V>(value: V & CoverageCheck<V, P>): PresentOf<V> | DefaultOf<P, ReasonsOf<V>>;
  /** Unwrap and project a value; a default replaces the projected result. */
  <V, U>(value: V & CoverageCheck<V, P>, project: (value: PresentOf<V>) => U): U | DefaultOf<P, ReasonsOf<V>>;
}

/** The boundary's return type: the body's result plus any propagated absences. */
export type WithAbsent<Ret, R extends Reason> = [R] extends [never]
  ? Ret
  : Ret extends Promise<infer X>
    ? Promise<X | Absent<R>>
    : Ret | Absent<R>;

class PropagateSignal {
  constructor(readonly absence: Absent) {}
}

/**
 * Declare how each absence reason is handled, once, for a whole function.
 *
 *     const getProfile = withPolicy("getProfile", {
 *       NotFound:      { action: "fail", message: "404: user not found" },
 *       Unavailable:   { action: "propagate" },
 *       NotApplicable: { action: "default", value: "(none)" },
 *     }, (use, id: string) => use(use(findUser(id)).address, (a) => a.city));
 *
 * Inside, `use(x)` unwraps x. TypeScript refuses `use(x)` if x can be absent
 * for a reason the policy does not cover. Propagated reasons are added to
 * the function's return type automatically.
 */
export function withPolicy<const P extends Policy, A extends unknown[], Ret>(
  name: string,
  policy: P,
  body: (use: Use<P>, ...args: A) => Ret,
): (...args: A) => WithAbsent<Ret, Propagated<P>> {
  const rules = validatePolicy(policy) as Record<string, Rule | undefined>;

  const resolve = (value: unknown): { present: true; value: unknown } | { present: false; value: unknown } => {
    if (!isAbsent(value)) return { present: true, value };
    const a = value as Absent;
    const rule = rules[a.reason];
    // Only reachable if types were bypassed (for example with `any`): a bug, not a deliberate stop.
    if (!rule) throw new TypeError(`unhandled absence: no policy in ${name} for ${a.explain()}`);
    if (rule.action === "default") return { present: false, value: rule.value };
    if (rule.action === "propagate") throw new PropagateSignal(a.withStep(name, "propagated by"));
    throw new AbsenceError(rule.message, a.withStep(name, "stopped by"));
  };

  const use = ((value: unknown, project?: (v: unknown) => unknown) => {
    const r = resolve(value);
    if (!r.present) return r.value;
    return project ? project(r.value) : r.value;
  }) as unknown as Use<P>;

  const unwrapSignal = (e: unknown): Absent => {
    if (e instanceof PropagateSignal) return e.absence;
    throw e;
  };

  const wrapped = (...args: A) => {
    try {
      const result = body(use, ...args);
      if (result instanceof Promise) return result.catch(unwrapSignal);
      return result;
    } catch (e) {
      return unwrapSignal(e);
    }
  };
  Object.defineProperty(wrapped, "name", { value: name });
  return wrapped as unknown as (...args: A) => WithAbsent<Ret, Propagated<P>>;
}
