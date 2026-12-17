// Case K02. Code extracted from an open-source TypeScript project.
interface HeadersInitEsque {
  [Symbol.iterator](): IterableIterator<[string, string]>;
}
export type HTTPHeaders =
  | HeadersInitEsque
  | Record<string, string[] | string | undefined>;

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
    return heads;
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
