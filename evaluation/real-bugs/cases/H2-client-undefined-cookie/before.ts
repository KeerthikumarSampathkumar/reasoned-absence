// hono src/client/client.ts at d6c0b0de^ (request building only; class simplified to a function)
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
