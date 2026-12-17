// tanstack/query 86e79571f^ packages/query-core/src/utils.ts (shallowEqualObjects)
// Converted by the fixed rules. Rule 2: parameter b, which may be missing, becomes
// Absent<'NotApplicable'>. Rule 5: the built-in property lookup b[key] is left unchanged.
import { type Absent, isAbsent } from 'reasoned-absence';

export function shallowEqualObjects<T extends Record<string, any>>(a: T, b: T | Absent<'NotApplicable'>): boolean {
  if (isAbsent(b) || Object.keys(a).length !== Object.keys(b).length) { // MIGRATION
    return false;
  }

  for (const key in a) {
    if (a[key] !== b[key]) { // BUG
      return false;
    }
  }

  return true;
}
