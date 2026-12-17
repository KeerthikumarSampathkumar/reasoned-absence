// nestjs c214393ad^ packages/core/router/router-explorer.ts (applyHostFilter) and routes-resolver.ts
// Converted by the fixed rules. Rule 3: decorator metadata comes from outside the checked code
// (reflect-metadata), so it enters through the adapter.
import { type Absent, fromNullable } from 'reasoned-absence';

declare const HOST_METADATA: string;
declare const Reflect: { getMetadata(key: string, target: object): any }; // reflect-metadata
declare function pathToRegexp(path: string): { regexp: RegExp; keys: { name: string }[] };

export function getHostMetadata(metatype: Function): string | RegExp | Array<string | RegExp> | Absent<'Unknown'> {
  return fromNullable(Reflect.getMetadata(HOST_METADATA, metatype), 'Reflect.getMetadata(HOST_METADATA)');
}

export function applyHostFilter(host: string | RegExp | Array<string | RegExp>, handler: Function) {
  if (!host) {
    return handler;
  }
  const hosts = Array.isArray(host) ? host : [host];
  const hostRegExps = hosts.map((host: string | RegExp) => {
    if (typeof host === 'string') {
      return pathToRegexp(host); // simplified (syntax error logging removed)
    }
    return { regexp: host, keys: [] }; // BUG
  });

  return (req: { hostname: string }, next: () => void) => {
    for (const exp of hostRegExps) {
      if (req.hostname.match(exp.regexp)) {
        return handler(req, next);
      }
    }
    next();
  }; // simplified (host params, unsupported-adapter warning removed)
}
