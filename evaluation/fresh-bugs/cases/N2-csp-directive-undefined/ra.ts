// nestjs c6c33f9b6^ packages/core/security/security-headers.ts (serializeContentSecurityPolicy)
// and packages/common/interfaces/http/security-headers-options.interface.ts
// Converted by the fixed rules. Rule 2: normalizeDirectiveValue's value parameter, which may be
// missing, becomes Absent<'NotApplicable'>.
import type { Absent } from 'reasoned-absence';

export type ContentSecurityPolicyDirectiveValue = string | readonly string[] | boolean | null;
export interface ContentSecurityPolicyOptions {
  useDefaults?: boolean;
  directives?: Record<string, ContentSecurityPolicyDirectiveValue>;
}

declare const DEFAULT_CONTENT_SECURITY_POLICY_DIRECTIVES: Record<string, readonly string[]>;
declare function normalizeDirectiveName(rawName: string): string;
const fail = (message: string): never => {
  throw new Error(`Invalid security headers configuration: ${message}`);
};
const isString = (v: unknown): v is string => typeof v === 'string';

export function serializeContentSecurityPolicy(options: ContentSecurityPolicyOptions = {}): string {
  const { useDefaults = true, directives = {} } = options;

  const result = new Map<string, readonly string[]>();
  if (useDefaults) {
    for (const [name, value] of Object.entries(DEFAULT_CONTENT_SECURITY_POLICY_DIRECTIVES)) {
      result.set(name, value);
    }
  }

  const seen = new Set<string>();
  const removed = new Set<string>();
  for (const [rawName, rawValue] of Object.entries(directives)) {
    const name = normalizeDirectiveName(rawName);
    if (seen.has(name)) {
      fail(`Content-Security-Policy directive "${name}" is set twice.`);
    }
    seen.add(name);

    const values = normalizeDirectiveValue(name, rawValue); // BUG
    if (values === null) {
      removed.add(name);
      result.delete(name);
    } else {
      result.set(name, values);
    }
  }
  return Array.from(result, ([name, values]) =>
    values.length > 0 ? `${name} ${values.join(' ')}` : name,
  ).join(';'); // simplified (default-src and empty-policy checks removed)
}

function normalizeDirectiveValue(
  name: string,
  value: ContentSecurityPolicyDirectiveValue | Absent<'NotApplicable'>,
): readonly string[] | null {
  if (value === null || value === false || value === undefined) { // BUG
    return null;
  }
  if (value === true) {
    return [];
  }
  const values = isString(value) ? [value] : value;
  if (!Array.isArray(values)) {
    return fail(`Content-Security-Policy directive "${name}" must be a string, a list of strings, a boolean or null.`);
  }
  return values; // simplified (per-item validation removed)
}
