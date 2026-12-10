import { fromNullable, isAbsent } from 'reasoned-absence'
// Converted by the fixed rules in METHOD.md. Rule 3: the incoming event enters through the adapter.
// The adapter checks the event itself, not fields inside it, so requestContext is still typed as present.
interface ApiGatewayRequestContext { domainName: string; stage: string }
interface ApiGatewayRequestContextV2 { domainName: string; http: { method: string } }
interface ALBRequestContext { elb: { targetGroupArn: string } }

interface APIGatewayProxyEvent { version?: string; path: string; requestContext: ApiGatewayRequestContext }
interface APIGatewayProxyEventV2 { version: string; rawPath: string; requestContext: ApiGatewayRequestContextV2 }
interface ALBProxyEvent { path: string; requestContext: ALBRequestContext }
type LambdaEvent = APIGatewayProxyEvent | APIGatewayProxyEventV2 | ALBProxyEvent

export const isProxyEventALB = (event: LambdaEvent): event is ALBProxyEvent => {
  return Object.hasOwn(event.requestContext, 'elb') // BUG
}

export const handle = (raw: LambdaEvent): string => {
  const event = fromNullable(raw, 'lambda event')
  if (isAbsent(event)) throw new TypeError(event.explain())
  return isProxyEventALB(event) ? event.requestContext.elb.targetGroupArn : 'api-gateway' // simplified
}
