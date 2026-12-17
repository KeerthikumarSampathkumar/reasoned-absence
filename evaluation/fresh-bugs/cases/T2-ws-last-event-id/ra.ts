// trpc 5708c6f42^ packages/client/src/links/wsLink/wsClient/wsClient.ts (handleIncomingRequest, end)
// and packages/server/src/unstable-core-do-not-import/rpc/envelopes.ts
// Converted by the fixed rules. Rule 2: the optional fields of the case's own envelope types
// (result.id, params.lastEventId) become Absent<'NotApplicable'>.
import type { Absent } from 'reasoned-absence';

export interface TRPCResult<TData = unknown> {
  data: TData;
  type?: 'data';
  /** The id of the message to keep track of in case of a reconnect */
  id: string | Absent<'NotApplicable'>;
}
type TRPCResultMessage =
  | { type: 'started'; data?: never }
  | { type: 'stopped'; data?: never }
  | TRPCResult;
export type TRPCResponseMessage = { id: number | string | null } & (
  | { result: TRPCResultMessage }
  | { error: { message: string } }
); // simplified

export interface TRPCClientOutgoingMessage {
  id: number | string | null;
  method: 'query' | 'mutation' | 'subscription';
  params: {
    path: string;
    input: unknown;
    /** The last event id that the client received */
    lastEventId: string | Absent<'NotApplicable'>;
  };
}

interface TrackedRequest {
  message: TRPCClientOutgoingMessage;
  callbacks: { next(m: TRPCResponseMessage): void; complete(): void };
}

export class WsClient {
  private readonly started = new WeakSet<TRPCClientOutgoingMessage>();
  constructor(private readonly requestManager: { delete(m: TRPCClientOutgoingMessage): void }) {}

  handleIncomingRequest(request: TrackedRequest, message: TRPCResponseMessage) {
    request.callbacks.next(message);

    let completed = true;
    if ('result' in message && request.message.method === 'subscription') {
      if (message.result.type === 'data') {
        request.message.params.lastEventId = message.result.id; // BUG
      } else if (message.result.type === 'started') {
        this.started.add(request.message);
      }

      if (message.result.type !== 'stopped') {
        completed = false;
      }
    }

    if (completed) {
      request.callbacks.complete();
      this.requestManager.delete(request.message);
    }
  }
}
