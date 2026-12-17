// tanstack/query 6b849cff2^ packages/query-core/src/queryObserver.ts (createResult, placeholder part)
// Converted by the fixed rules. Rule 2: result data that is not loaded yet becomes Absent<'Pending'>;
// the optional placeholderData option, the not-yet-set previous result options and the optional
// data parameters become Absent<'NotApplicable'> / Absent<'Pending'>. Rule 6: `!` and `as` are kept.
import { type Absent, absent, isPresent } from 'reasoned-absence';

export interface QueryObserverResult<TData> {
  data: TData | Absent<'Pending'>;
  isPlaceholderData: boolean;
} // simplified

export interface QueryObserverOptions<TData> {
  placeholderData: TData | ((previousData: TData | Absent<'Pending'>) => TData | undefined) | Absent<'NotApplicable'>;
} // simplified

declare function replaceData<TData>(prevData: TData | Absent<'Pending'>, data: TData): TData; // simplified

export class QueryObserver<TData> {
  #currentResult: QueryObserverResult<TData> = undefined!;
  #currentResultOptions: QueryObserverOptions<TData> | Absent<'Pending'> = absent('Pending', 'no result yet');

  constructor(public options: QueryObserverOptions<TData>) {}

  placeholderState(data: TData | Absent<'Pending'>, status: 'pending' | 'success' | 'error') {
    const options = this.options;
    const prevResult = this.#currentResult as QueryObserverResult<TData> | undefined;
    const prevResultOptions = this.#currentResultOptions;
    let isPlaceholderData = false;
    let skipSelect = false;

    if (options.placeholderData !== undefined && data === undefined && status === 'pending') {
      let placeholderData;

      // Memoize placeholder data
      if (
        prevResult?.isPlaceholderData &&
        isPresent(prevResultOptions) && options.placeholderData === prevResultOptions.placeholderData // MIGRATION
      ) {
        placeholderData = prevResult.data;
        // we have to skip select when reading this memoization
        // because prevResult.data is already "selected"
        skipSelect = true;
      } else {
        // compute placeholderData
        placeholderData =
          typeof options.placeholderData === 'function'
            ? (options.placeholderData as (previousData: TData | undefined) => TData | undefined)(undefined) // simplified
            : options.placeholderData;
      }

      if (placeholderData !== undefined) { // BUG
        status = 'success';
        data = replaceData(prevResult?.data, placeholderData as unknown) as TData;
        isPlaceholderData = true;
      }
    }
    return { data, status, isPlaceholderData, skipSelect };
  }
}
