// trpc 04cf0abc3^ packages/client/src/links/internals/httpUtils.ts (fetchHTTPResponse) and links/types.ts
// Converted by the fixed rules. Rule 2: a header value of the case's own HTTPHeaders type that may
// be missing becomes Absent<'NotApplicable'>.
import type { Absent } from 'reasoned-absence';

interface HeadersInitEsque {
  [Symbol.iterator](): IterableIterator<[string, string]>;
}
export type HTTPHeaders =
  | HeadersInitEsque
  | Record<string, string[] | string | Absent<'NotApplicable'>>;

type FetchEsque = (input: string, init?: RequestInit) => Promise<Response>; // simplified

export type HTTPRequestOptions = {
  contentTypeHeader?: string;
  methodOverride?: 'POST';
  type: 'query' | 'mutation';
  url: string;
  fetch: FetchEsque;
  signal: AbortSignal | null;
  body: string | undefined; // simplified (getBody)
  headers: () => HTTPHeaders | Promise<HTTPHeaders>;
};

export async function fetchHTTPResponse(opts: HTTPRequestOptions) {
  const method = opts.methodOverride ?? (opts.type === 'query' ? 'GET' : 'POST');
  const resolvedHeaders = await (async () => {
    const heads = await opts.headers();
    if (Symbol.iterator in heads) {
      return Object.fromEntries(heads);
    }
    return heads; // BUG
  })();
  const hasContentType = Object.keys(resolvedHeaders).some(
    (key) => key.toLowerCase() === 'content-type',
  );
  const headers = {
    ...(opts.contentTypeHeader && method !== 'GET' && !hasContentType
      ? { 'content-type': opts.contentTypeHeader }
      : {}),
    ...resolvedHeaders,
  };

  return opts.fetch(opts.url, {
    method,
    signal: opts.signal,
    body: opts.body,
    headers,
  });
}
