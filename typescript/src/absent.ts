import { type Reason, isReason } from "./reasons.js";

const BRAND = Symbol.for("reasoned-absence.Absent");
const MAX_MESSAGE = 500;

/** One step in an absence's history: where it was created or passed on. */
export interface OriginStep {
  readonly where: string;
  readonly note?: string;
}

let captureStacks = true;

/**
 * Library-wide settings.
 * `captureStacks: false` skips recording the source location of each
 * absence (faster; origins then show only the labels you give them).
 */
export function configure(options: { captureStacks?: boolean }): void {
  if (options.captureStacks !== undefined) captureStacks = options.captureStacks;
}

/** Source location of the code that called `skip`. */
export function callerLocation(skip: Function): string {
  if (!captureStacks) return "unknown location";
  const holder: { stack?: string } = {};
  const E = Error as unknown as {
    captureStackTrace?: (target: object, skipFn?: Function) => void;
  };
  if (typeof E.captureStackTrace === "function") E.captureStackTrace(holder, skip);
  else holder.stack = new Error().stack ?? "";
  const line = (holder.stack ?? "")
    .split("\n")
    .map((s) => s.trim())
    .find((s) => s.startsWith("at "));
  if (!line) return "unknown location";
  let where = line.slice(3).replace(/^async /, "");
  where = where.replace(/file:\/\//g, "");
  const cwd = (globalThis as { process?: { cwd?: () => string } }).process?.cwd?.();
  if (cwd) where = where.split(cwd + "/").join("");
  return where;
}

/**
 * A value that is absent for a stated reason.
 *
 * Use it in a union with the present type: `User | Absent<"NotFound">`.
 * TypeScript then refuses to read `.name` until the absence is handled,
 * and `match` refuses to compile unless every possible reason is handled.
 */
export class Absent<R extends Reason = Reason> {
  /** Makes the type nominal: plain objects can never pass as an Absent. */
  private declare readonly __reasonedAbsence: R;
  readonly [BRAND] = true;

  constructor(
    readonly reason: R,
    readonly message: string,
    readonly origin: readonly OriginStep[],
  ) {
    if (!isReason(reason)) throw new TypeError(`unknown absence reason ${String(reason)}`);
    this.message = String(message ?? "").slice(0, MAX_MESSAGE);
    this.origin = Object.freeze(origin.map((s) => Object.freeze({ ...s })));
    Object.freeze(this);
  }

  /** Where the absence was first created. */
  get where(): string {
    return this.origin[0]?.where ?? "unknown location";
  }

  /** A copy with one more step added to its history. */
  withStep(where: string, note?: string): Absent<R> {
    const step: OriginStep = note === undefined ? { where } : { where, note };
    return new Absent(this.reason, this.message, [...this.origin, step]);
  }

  /** Human-readable explanation: reason, message and full history. */
  explain(): string {
    const [first, ...rest] = this.origin;
    let out = `absent(${this.reason})`;
    if (first) out += ` from ${first.where}${first.note ? ` [${first.note}]` : ""}`;
    if (this.message) out += `: ${this.message}`;
    for (const step of rest) out += ` -> ${step.note ? step.note + " " : ""}${step.where}`;
    return out;
  }

  toString(): string {
    return this.explain();
  }

  /** JSON form: `{"$absent": "<reason>", "message": "..."}`. */
  toJSON(): { $absent: R; message?: string } {
    return this.message ? { $absent: this.reason, message: this.message } : { $absent: this.reason };
  }
}

/** Create an absent value with a reason, an optional message, and its origin. */
export function absent<R extends Reason>(reason: R, message = "", label?: string): Absent<R> {
  const where = callerLocation(absent);
  return new Absent(reason, message, [label ? { where, note: label } : { where }]);
}

/** True if the value is an Absent (works across duplicate copies of this library). */
export function isAbsent(value: unknown): value is Absent<Reason> {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as unknown as Record<symbol, unknown>)[BRAND] === true
  );
}

/** True if the value is present (not an Absent). */
export function isPresent<V>(value: V): value is Exclude<V, Absent<Reason>> {
  return !isAbsent(value);
}

/** The reasons a type can be absent for. */
export type ReasonsOf<V> = V extends Absent<infer R> ? R : never;

/** The present part of a possibly-absent type. */
export type PresentOf<V> = Exclude<V, Absent<Reason>>;

/** A value of type T, or absent for one of the reasons R. */
export type Maybe<T, R extends Reason> = T | Absent<R>;

/** Raised when a policy deliberately stops, or a phase rule is broken. */
export class AbsenceError extends Error {
  constructor(
    message: string,
    readonly absent: Absent,
  ) {
    super(`${message} [${absent.explain()}]`);
    this.name = "AbsenceError";
  }
}
