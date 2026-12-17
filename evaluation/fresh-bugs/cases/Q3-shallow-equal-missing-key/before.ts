// tanstack/query 86e79571f^ packages/query-core/src/utils.ts (shallowEqualObjects)
export function shallowEqualObjects<T extends Record<string, any>>(a: T, b: T | undefined): boolean {
  if (!b || Object.keys(a).length !== Object.keys(b).length) {
    return false;
  }

  for (const key in a) {
    if (a[key] !== b[key]) { // BUG
      return false;
    }
  }

  return true;
}
