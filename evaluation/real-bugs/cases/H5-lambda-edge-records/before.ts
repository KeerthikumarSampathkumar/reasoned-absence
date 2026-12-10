// hono src/adapter/lambda-edge/handler.ts at 6cadf753^ (types reduced to the fields used)
type CloudFrontHeaders = Record<string, { key?: string; value: string }[]>
interface CloudFrontConfig { distributionDomainName: string }
interface CloudFrontRequest {
  uri: string
  method: string
  querystring: string
  headers: CloudFrontHeaders
}
interface CloudFrontEvent {
  cf: { config: CloudFrontConfig; request: CloudFrontRequest }
}
export interface CloudFrontEdgeEvent {
  Records: CloudFrontEvent[]
}

export const createRequest = (event: CloudFrontEdgeEvent): Request => {
  const queryString = event.Records[0].cf.request.querystring // BUG
  const host =
    event.Records[0].cf.request.headers?.host?.[0]?.value ||
    event.Records[0].cf.config.distributionDomainName
  const urlPath = `https://${host}${event.Records[0].cf.request.uri}`
  const url = queryString ? `${urlPath}?${queryString}` : urlPath
  return new Request(url, { method: event.Records[0].cf.request.method })
}
