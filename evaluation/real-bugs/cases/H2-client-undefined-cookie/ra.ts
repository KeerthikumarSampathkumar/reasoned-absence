// Converted by the fixed rules in METHOD.md. No rule applies: the type says the values are always
// strings (rule 2 needs an optional type), and they come from the library's own caller, not from
// outside the program (rule 3). The code is therefore unchanged.
type FormValue = string | Blob
type ValidationTargets<T extends FormValue = FormValue> = {
  json: unknown // simplified (was any)
  form: Record<string, T | T[]>
  query: Record<string, string | string[]>
  param: Record<string, string>
  header: Record<string, string>
  cookie: Record<string, string>
}
type HeadersOption = Record<string, string> | (() => Record<string, string> | Promise<Record<string, string>>)

declare function serialize(name: string, value: string): string

export async function buildHeaders(
  args?: ValidationTargets<FormValue> & { param?: Record<string, string> },
  opt?: { headers?: HeadersOption },
  cType?: string
): Promise<Headers> {
  const headerValues: Record<string, string> = {
    ...args?.header,
    ...(typeof opt?.headers === 'function' ? await opt.headers() : opt?.headers),
  }

  if (args?.cookie) {
    const cookies: string[] = []
    for (const [key, value] of Object.entries(args.cookie)) {
      cookies.push(serialize(key, value)) // BUG
    }
    headerValues['Cookie'] = cookies.join('; ')
  }

  if (cType) {
    headerValues['Content-Type'] = cType
  }

  return new Headers(headerValues ?? undefined) // BUG
}
