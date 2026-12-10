import { type Reason } from "./reasons.js";
import { Absent, type PresentOf, type ReasonsOf, isAbsent } from "./absent.js";

/** One handler for the present value, and one for every possible reason. */
export type ExhaustiveHandlers<V, U> = {
  present: (value: PresentOf<V>) => U;
} & {
  [K in ReasonsOf<V>]: (absence: Absent<K>) => U;
};

/** One handler for the present value, some reasons, and `_` for the rest. */
export type FallbackHandlers<V, U> = {
  present: (value: PresentOf<V>) => U;
  _: (absence: Absent<ReasonsOf<V>>) => U;
} & {
  [K in ReasonsOf<V>]?: (absence: Absent<K>) => U;
};

/** Any valid set of handlers for V. */
export type Handlers<V> = ExhaustiveHandlers<V, unknown> | FallbackHandlers<V, unknown>;

/** The union of what the handlers return. */
export type HandlerResult<H> = {
  [K in keyof H]-?: H[K] extends (...args: never[]) => infer R ? R : never;
}[keyof H];

/**
 * Handle a possibly-absent value. TypeScript reports an error if any
 * reason the value can be absent for has no handler (and there is no `_`).
 */
export function match<V, H extends Handlers<V>>(value: V, handlers: H): HandlerResult<H> {
  const h = handlers as unknown as Record<string, ((v: unknown) => unknown) | undefined>;
  type Out = HandlerResult<H>;
  if (!isAbsent(value)) return h.present!(value) as Out;
  const specific = h[(value as Absent<Reason>).reason];
  if (specific) return specific(value) as Out;
  if (h._) return h._(value) as Out;
  // Only reachable if types were bypassed (for example with `any`).
  throw new TypeError(`match has no handler for ${(value as Absent<Reason>).explain()}`);
}

/**
 * Turn a null or undefined coming from unchecked code (an untyped library,
 * JSON, a legacy API) into an explained absence: `absent(Unknown)` with
 * the source name and the call site.
 */
export function fromNullable<T>(value: T, source: string): NonNullable<T> | Absent<"Unknown"> {
  return adapt(value, source, fromNullable);
}

function adapt<T>(value: T, source: string, skip: Function): NonNullable<T> | Absent<"Unknown"> {
  if (value === null || value === undefined) {
    return new Absent("Unknown", `${source} returned ${value === null ? "null" : "undefined"}`, [
      { where: callSite(skip), note: source },
    ]);
  }
  return value as NonNullable<T>;
}

/**
 * Wrap a function from unchecked code so every call goes through the
 * boundary adapter. Its result type becomes `NonNullable<R> | Absent<"Unknown">`,
 * even if the library's own type definitions claim it never returns null.
 */
export function wrapUnchecked<A extends unknown[], R>(
  fn: (...args: A) => R,
  source: string,
): (...args: A) => NonNullable<R> | Absent<"Unknown"> {
  const wrapped = (...args: A) => adapt(fn(...args), source, wrapped);
  return wrapped;
}

import { callerLocation as callSite } from "./absent.js";
