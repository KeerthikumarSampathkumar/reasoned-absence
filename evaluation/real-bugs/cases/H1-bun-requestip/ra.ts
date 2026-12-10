// Converted by the fixed rules in METHOD.md. Rule 3: the platform's server object and the
// result of its requestIP() call come from outside the program, so they enter through the adapter.
import { type Absent, fromNullable, isAbsent } from 'reasoned-absence'

type Context = { env: unknown; req: { raw: Request } } // simplified

type AddressType = 'IPv6' | 'IPv4' | undefined
type NetAddrInfo = {
  transport?: 'tcp' | 'udp'
  port?: number
  address?: string
  addressType?: AddressType
} & ({ address: string; addressType: AddressType } | {})
interface ConnInfo {
  remote: NetAddrInfo
}
type GetConnInfo = (c: Context) => ConnInfo

export interface BunServer {
  requestIP?: (req: Request) => {
    address: string
    family: string
    port: number
  }
  upgrade<T>(req: Request, options?: { data: T }): boolean
}

export const getBunServer = (c: Context): BunServer | Absent<'Unknown'> =>
  fromNullable(
    ('server' in (c.env as object) ? (c.env as { server: unknown }).server : c.env) as BunServer | undefined, // simplified
    'c.env.server',
  )

export const getConnInfo: GetConnInfo = (c: Context) => {
  const server = getBunServer(c)

  if (isAbsent(server)) { // MIGRATION
    throw new TypeError('env has to include the 2nd argument of fetch.')
  }
  if (typeof server.requestIP !== 'function') {
    throw new TypeError('server.requestIP is not a function.')
  }
  const info = fromNullable(server.requestIP(c.req.raw), 'server.requestIP')

  return {
    remote: {
      address: info.address, // BUG
      addressType: info.family === 'IPv6' || info.family === 'IPv4' ? info.family : undefined, // BUG
      port: info.port, // BUG
    },
  }
}
