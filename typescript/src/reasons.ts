/**
 * The standard, cross-language set of reasons a value can be absent.
 * Each one replaces one of the jobs a plain `null` is used for today.
 */
export const REASONS = [
  "NotFound", // looked for it; it does not exist
  "Pending", // will be set in a later, named phase
  "NotApplicable", // legitimately has no value
  "End", // structural terminator (end of a list, leaf of a tree)
  "Unavailable", // exists elsewhere but could not be loaded
  "Withheld", // exists but is hidden (permissions, privacy)
  "Released", // was present; deliberately cleared
  "Failed", // producing it went wrong
  "Unknown", // came from unchecked code as a plain null or undefined
] as const;

export type Reason = (typeof REASONS)[number];

const REASON_SET: ReadonlySet<string> = new Set(REASONS);

export function isReason(value: unknown): value is Reason {
  return typeof value === "string" && REASON_SET.has(value);
}
