/**
 * The example programs the Python prototype REJECTS, written in TypeScript.
 *
 * Each unsafe line carries `@ts-expect-error`. If TypeScript ever stops
 * reporting an error on that line, compilation fails with "Unused
 * '@ts-expect-error' directive", so this file is itself the test.
 * The functions are type-checked, never run.
 */
import { fromNullable, isPresent, match, withPolicy, wrapUnchecked } from "../src/index.js";
import {
  type Env,
  type Resource,
  type User,
  fetchProfile,
  findUser,
  legacyLookup,
  makeList,
  release,
} from "./world.js";

/** P01: lookup used without a check (Not found). */
export function P01(env: Env): string {
  const u = findUser(env, env.uid);
  // @ts-expect-error  'name' does not exist on User | Absent<"NotFound">
  return u.name;
}

/** P04: second list element read without checking (End of structure). */
export function P04(env: Env): number {
  const l = makeList(env);
  if (isPresent(l)) {
    const x = l.next;
    // @ts-expect-error  'val' does not exist on ListNode | Absent<"End">
    return x.val;
  }
  return 0;
}

/** P10: resource used after it was released (Released). */
export function P10(): number {
  const r: Resource = { handle: "fd-7" };
  release(r);
  // @ts-expect-error  'length' does not exist on string | Absent<"Released">
  return r.handle.length;
}

/** P11: legacy library result used directly, imported through the adapter (Legacy interop). */
export function P11(env: Env): string {
  const u = legacyLookup(env, env.uid);
  // @ts-expect-error  'name' does not exist on User | Absent<"Unknown">
  return u.name;
}

/** P14: possibly-absent value passed to a parameter that must be present (Not found). */
function greet(user: User): string {
  return user.name;
}
export function P14(env: Env): string {
  const u = findUser(env, env.uid);
  // @ts-expect-error  Absent<"NotFound"> is not assignable to User
  return greet(u);
}

/** P15: match forgets one reason, NotFound (Exhaustiveness). */
export function P15(env: Env): string {
  // @ts-expect-error  handlers are missing NotFound
  return match(fetchProfile(env, env.uid), {
    present: (u: User) => u.name,
    Unavailable: () => "service busy, try later",
  });
}

/** P16: policy propagates a reason the declared return type does not allow (Policy misuse). */
// @ts-expect-error  returns string | Absent<"NotFound">, not string
export const P16: (env: Env) => string = withPolicy(
  "P16",
  { NotFound: { action: "propagate" } },
  (use, env: Env) => use(findUser(env, env.uid)).name,
);

/** P17: check on a copy, use of the original. Safe, but rejected (Known limitation). */
export function P17(env: Env): string {
  const u = findUser(env, env.uid);
  const v = u;
  if (isPresent(v)) {
    // @ts-expect-error  TypeScript narrows v, not u (same limitation as the prototype)
    return u.name;
  }
  return "guest";
}

/** Extra: a policy that does not cover every reason is refused, naming the missing one. */
export const X02 = withPolicy(
  "X02",
  { NotFound: { action: "propagate" } },
  // @ts-expect-error  add a boundary policy for "Unavailable"
  (use, env: Env) => use(fetchProfile(env, env.uid)).name,
);

/** Extra (0.5): adapting a value typed any without saying what it is gives an unusable result. */
export function X04(meta: any): string { // eslint-disable-line @typescript-eslint/no-explicit-any
  const host = fromNullable(meta, "metadata");
  // @ts-expect-error  the adapter was given a value typed any: pass a type argument
  return host.toUpperCase();
}

/** Extra (0.5): the same through wrapUnchecked. */
export function X05(lib: { get(key: string): any }): string { // eslint-disable-line @typescript-eslint/no-explicit-any
  const get = wrapUnchecked(lib.get, "lib.get");
  // @ts-expect-error  the adapter was given a value typed any: pass a type argument
  const value: string = get("host");
  return value;
}

