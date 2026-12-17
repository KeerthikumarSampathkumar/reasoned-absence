// trpc 8edb20ac7^ packages/server/src/unstable-core-do-not-import/stream/sse.ts (sseStreamProducer)
// Converted by the fixed rules. Rule 3: the result of the platform's JSON.stringify comes from
// outside the program, so it enters through the adapter.
import { fromNullable } from 'reasoned-absence';

type Serialize = (value: any) => any;
declare const PING_SYM: unique symbol;
declare function isTrackedEnvelope(value: unknown): value is [string, unknown];

interface SSEvent {
  id?: string;
  data: unknown;
  comment?: string;
  event?: string;
}

export interface SSEStreamProducerOptions<TValue = unknown> {
  serialize?: Serialize;
  data: AsyncIterable<TValue>;
}

export function sseStreamProducer<TValue = unknown>(opts: SSEStreamProducerOptions<TValue>) {
  const serialize: Serialize = opts.serialize ?? ((v: unknown) => v); // simplified

  async function* generator(): AsyncIterable<SSEvent, void> {
    const iterable: AsyncIterable<TValue | typeof PING_SYM> = opts.data; // simplified (ping, grace)
    let value: null | Awaited<TValue> | typeof PING_SYM;
    let chunk: null | SSEvent;

    for await (value of iterable) {
      if (value === PING_SYM) {
        yield { event: 'ping', data: '' };
        continue;
      }

      chunk = isTrackedEnvelope(value) ? { id: value[0], data: value[1] } : { data: value };

      chunk.data = fromNullable(JSON.stringify(serialize(chunk.data)), 'JSON.stringify'); // BUG

      yield chunk; // simplified (lastEventId bookkeeping removed)

      value = null;
      chunk = null;
    }
  }
  return generator;
}
