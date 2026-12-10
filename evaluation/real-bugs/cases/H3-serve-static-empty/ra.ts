// Converted by the fixed rules in METHOD.md. Rule 1: getContent is the middleware's own lookup
// API and null means "not found", so it returns Absent<"NotFound">.
import { type Absent, isPresent } from 'reasoned-absence'

type Data = string | ArrayBuffer | ReadableStream
interface Ctx {
  header(name: string, value: string): void
  body(data: Data): Response
  newResponse(body: ReadableStream | null, init: ResponseInit): Response
}
declare function getMimeType(path: string, mimes?: Record<string, string>): string | undefined

export const serveFile = async (
  path: string,
  c: Ctx,
  getContent: (path: string, c: Ctx) => Promise<Data | Response | Absent<'NotFound'>>,
  next: () => Promise<void>,
  onNotFound?: (path: string, c: Ctx) => void | Promise<void>
): Promise<Response | undefined> => {
  const content = await getContent(path, c)

  if (content instanceof Response) {
    return c.newResponse(content.body, content)
  }

  if (isPresent(content)) { // BUG // MIGRATION
    const mimeType = getMimeType(path)
    c.header('Content-Type', mimeType || 'application/octet-stream')
    return c.body(content)
  }

  await onNotFound?.(path, c)
  await next()
  return
}
