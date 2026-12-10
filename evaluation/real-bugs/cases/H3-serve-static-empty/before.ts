// hono src/middleware/serve-static/index.ts at 03a9416a^ (request-path handling and compression omitted)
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
  getContent: (path: string, c: Ctx) => Promise<Data | Response | null>,
  next: () => Promise<void>,
  onNotFound?: (path: string, c: Ctx) => void | Promise<void>
): Promise<Response | undefined> => {
  const content = await getContent(path, c)

  if (content instanceof Response) {
    return c.newResponse(content.body, content)
  }

  if (content) { // BUG
    const mimeType = getMimeType(path)
    c.header('Content-Type', mimeType || 'application/octet-stream')
    return c.body(content)
  }

  await onNotFound?.(path, c)
  await next()
  return
}
