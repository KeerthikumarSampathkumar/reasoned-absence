// Case K06. Code extracted from an open-source TypeScript project.
export function shallowEqualObjects<T extends Record<string, any>>(a: T, b: T | undefined): boolean {
  if (!b || Object.keys(a).length !== Object.keys(b).length) {
    return false;
  }

  for (const key in a) {
    if (a[key] !== b[key]) {
      return false;
    }
  }

  return true;
}
