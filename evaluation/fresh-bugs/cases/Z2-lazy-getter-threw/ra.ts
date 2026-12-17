// zod 6fd04774^ packages/zod/src/v4/core/util.ts (defineLazy)
// Converted by the fixed rules. No rule applies: `value` is a local variable, not a field or
// parameter of the case's own data types (rule 2), and the `as` cast is kept (rule 6). The code is
// unchanged.
const EVALUATING = Symbol.for('{{zod.evaluating}}') as unknown as symbol & { readonly brand: 'evaluating' }; // simplified

export function defineLazy<T, K extends keyof T>(object: T, key: K, getter: () => T[K]): void {
  let value: T[K] | typeof EVALUATING | undefined = undefined;
  Object.defineProperty(object, key, {
    get() {
      if (value === EVALUATING) {
        // Circular reference detected, return undefined to break the cycle
        return undefined as T[K];
      }
      if (value === undefined) {
        value = EVALUATING;
        value = getter(); // BUG
      }
      return value;
    },
    set(v) {
      Object.defineProperty(object, key, { value: v });
    },
    configurable: true,
  });
}
