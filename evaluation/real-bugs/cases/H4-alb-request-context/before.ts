// hono src/adapter/aws-lambda/handler.ts and types.ts at 7ebf8544^ (event types reduced to the fields used)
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

export const handle = (event: LambdaEvent): string =>
  isProxyEventALB(event) ? event.requestContext.elb.targetGroupArn : 'api-gateway' // simplified
