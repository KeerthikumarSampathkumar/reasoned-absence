// tanstack/query 331f45a2d^ packages/query-core/src/mutationObserver.ts (setOptions) and utils.ts
// Converted by the fixed rules. Rule 2: shallowEqualObjects' parameter b, which may be missing,
// becomes Absent<'NotApplicable'>. Rule 6: the developer's `!` and `as` are kept.
import { type Absent, isAbsent } from 'reasoned-absence';

const hasOwn = Object.prototype.hasOwnProperty;

export function shallowEqualObjects<T extends Record<string, any>>(a: T, b: T | Absent<'NotApplicable'>): boolean {
  if (isAbsent(b) || Object.keys(a).length !== Object.keys(b).length) { // MIGRATION
    return false;
  }
  for (const key of Object.keys(a)) {
    if (!hasOwn.call(b, key) || a[key] !== b[key]) {
      return false;
    }
  }
  return true;
}

interface MutationObserverOptions {
  mutationKey?: readonly unknown[];
  mutationFn?: (variables: unknown) => Promise<unknown>;
} // simplified

interface QueryClient {
  defaultMutationOptions(options: MutationObserverOptions): MutationObserverOptions;
  getMutationCache(): {
    notify(event: { type: 'observerOptionsUpdated'; observer: MutationObserver }): void; // simplified
  };
}

export class MutationObserver {
  options!: MutationObserverOptions;
  #client: QueryClient;

  constructor(client: QueryClient, options: MutationObserverOptions) {
    this.#client = client;
    this.setOptions(options);
  }

  setOptions(options: MutationObserverOptions) {
    const prevOptions = this.options as MutationObserverOptions | undefined;
    this.options = this.#client.defaultMutationOptions(options);
    if (!shallowEqualObjects(this.options, prevOptions)) { // BUG
      this.#client.getMutationCache().notify({
        type: 'observerOptionsUpdated',
        observer: this,
      });
    }

    // simplified (mutationKey reset and pending-mutation update removed)
  }
}
