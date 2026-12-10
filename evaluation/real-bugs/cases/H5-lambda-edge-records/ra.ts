// Converted by the fixed rules in METHOD.md. Rule 3: the incoming event enters through the adapter,
// which checks the event itself. Rule 5: the array index is left unchanged.
import { fromNullable, isAbsent } from 'reasoned-absence'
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

export const createRequest = (raw: CloudFrontEdgeEvent): Request => {
  const event = fromNullable(raw, 'lambda@edge event')
  if (isAbsent(event)) throw new TypeError(event.explain())
  const queryString = event.Records[0].cf.request.querystring // BUG
  const host =
    event.Records[0].cf.request.headers?.host?.[0]?.value ||
    event.Records[0].cf.config.distributionDomainName
  const urlPath = `https://${host}${event.Records[0].cf.request.uri}`
  const url = queryString ? `${urlPath}?${queryString}` : urlPath
  return new Request(url, { method: event.Records[0].cf.request.method })
}
