import { Absent, AbsenceError, callerLocation, isAbsent } from "./absent.js";

interface Expectation {
  owner: object;
  ownerName: string;
  key: PropertyKey;
  until: number;
}

/**
 * Named lifecycle phases for values that are set later (`Pending`).
 *
 * TypeScript cannot track phases on its own, so this part is checked at
 * run time: moving into a later phase fails early, with a clear message,
 * if a field that should have been set is still pending, and reading a
 * pending field before its phase fails instead of crashing later.
 */
export class Lifecycle<const Ph extends string> {
  private current = 0;
  private readonly expectations: Expectation[] = [];

  constructor(readonly phases: readonly Ph[]) {
    if (phases.length === 0) throw new TypeError("a lifecycle needs at least one phase");
    if (new Set(phases).size !== phases.length) throw new TypeError("phase names must be unique");
  }

  get phase(): Ph {
    return this.phases[this.current]!;
  }

  private index(phase: Ph): number {
    const i = this.phases.indexOf(phase);
    if (i < 0) throw new TypeError(`unknown phase ${phase}`);
    return i;
  }

  /** A Pending value, recording where it was created. */
  pending(message = ""): Absent<"Pending"> {
    return new Absent("Pending", message, [{ where: callerLocation(this.pending) }]);
  }

  /** Declare that `owner[key]` must be set by the end of phase `until`. */
  expect<O extends object>(owner: O, key: keyof O & string, until: Ph, ownerName?: string): void {
    const name = ownerName ?? (owner.constructor?.name && owner.constructor.name !== "Object" ? owner.constructor.name : "object");
    this.expectations.push({ owner, ownerName: name, key, until: this.index(until) });
  }

  /** Move to a later phase, checking that every field due earlier was set. */
  enter(phase: Ph): void {
    const next = this.index(phase);
    if (next < this.current) throw new TypeError(`cannot go back from ${this.phase} to ${phase}`);
    for (const e of this.expectations) {
      if (e.until >= next) continue;
      const v = (e.owner as Record<PropertyKey, unknown>)[e.key];
      if (isAbsent(v) && v.reason === "Pending") {
        throw new AbsenceError(
          `${e.ownerName}.${String(e.key)} was never set during ${this.phases[e.until]}`,
          v.withStep(`entering ${phase}`, "checked when"),
        );
      }
    }
    this.current = next;
  }

  /** Read a field that is Pending until some phase; fails if read too early. */
  get<O extends object, K extends keyof O>(owner: O, key: K): Exclude<O[K], Absent<"Pending">> {
    const v = owner[key];
    const e = this.expectations.find((x) => x.owner === owner && x.key === key);
    if (e && this.current <= e.until && isAbsent(v)) {
      throw new AbsenceError(
        `${e.ownerName}.${String(key)} read during ${this.phase}, before ${this.phases[e.until]} sets it`,
        (v as Absent).withStep(callerLocation(this.get), "read at"),
      );
    }
    if (isAbsent(v) && (v as Absent).reason === "Pending") {
      throw new AbsenceError(`${String(key)} is still pending in phase ${this.phase}`, v as Absent);
    }
    return v as Exclude<O[K], Absent<"Pending">>;
  }
}

export function lifecycle<const Ph extends string>(phases: readonly Ph[]): Lifecycle<Ph> {
  return new Lifecycle(phases);
}
