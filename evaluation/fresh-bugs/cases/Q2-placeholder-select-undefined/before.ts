// tanstack/query 6b849cff2^ packages/query-core/src/queryObserver.ts (createResult, placeholder part)
export interface QueryObserverResult<TData> {
  data: TData | undefined;
  isPlaceholderData: boolean;
} // simplified

export interface QueryObserverOptions<TData> {
  placeholderData?: TData | ((previousData: TData | undefined) => TData | undefined);
} // simplified

declare function replaceData<TData>(prevData: TData | undefined, data: TData): TData; // simplified

export class QueryObserver<TData> {
  #currentResult: QueryObserverResult<TData> = undefined!;
  #currentResultOptions?: QueryObserverOptions<TData>;

  constructor(public options: QueryObserverOptions<TData>) {}

  placeholderState(data: TData | undefined, status: 'pending' | 'success' | 'error') {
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
        options.placeholderData === prevResultOptions?.placeholderData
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
