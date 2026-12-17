// nestjs c214393ad^ packages/core/router/router-explorer.ts (applyHostFilter) and routes-resolver.ts
declare const HOST_METADATA: string;
declare const Reflect: { getMetadata(key: string, target: object): any }; // reflect-metadata
declare function pathToRegexp(path: string): { regexp: RegExp; keys: { name: string }[] };

export function getHostMetadata(metatype: Function): string | RegExp | Array<string | RegExp> | undefined {
  return Reflect.getMetadata(HOST_METADATA, metatype);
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
