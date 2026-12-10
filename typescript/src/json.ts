import { type Reason, isReason } from "./reasons.js";
import { Absent } from "./absent.js";

/** The JSON form of an absence. */
export type EncodedAbsent<R extends Reason = Reason> = { $absent: R; message?: string };

const MAX_MESSAGE = 500;

/**
 * JSON.parse reviver: turns `{"$absent": "<reason>", "message": "..."}`
 * back into an Absent, so the reason survives between services.
 * Unknown reasons become `Unknown` (never trusted blindly), and objects
 * with any other keys are left alone.
 */
export function reviveAbsent(_key: string, value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  const obj = value as Record<string, unknown>;
  if (!Object.prototype.hasOwnProperty.call(obj, "$absent")) return value;
  const keys = Object.keys(obj);
  if (!keys.every((k) => k === "$absent" || k === "message")) return value;
  const raw = obj.$absent;
  const message = typeof obj.message === "string" ? obj.message.slice(0, MAX_MESSAGE) : "";
  if (isReason(raw)) return new Absent(raw, message, [{ where: "decoded from JSON" }]);
  return new Absent("Unknown", message, [
    { where: "decoded from JSON", note: `unrecognised reason ${JSON.stringify(String(raw)).slice(0, 60)}` },
  ]);
}

/** JSON.stringify that encodes absences with their reason. */
export function encode(value: unknown, space?: number): string {
  return JSON.stringify(value, null, space);
}

/** JSON.parse that restores absences. The result type is up to the caller to declare. */
export function decode<T = unknown>(text: string): T {
  return JSON.parse(text, reviveAbsent) as T;
}
