// Reproduction against zustand main (commit 6fd8b39), using a fake Redux DevTools extension.
let listener: ((m: { type: string; payload?: unknown; state?: string }) => void) | undefined
;(globalThis as any).window = {
  __REDUX_DEVTOOLS_EXTENSION__: {
    connect: () => ({ subscribe: (l: typeof listener) => { listener = l; return () => {} }, init() {}, send() {} }),
  },
}
const { createStore } = await import('./zustand/src/vanilla.ts')
const { devtools } = await import('./zustand/src/middleware/devtools.ts')

// Case 1: no `store` option, message {"type":"__setState","state":null}
const s1 = createStore(devtools(() => ({ count: 1 }), { enabled: true }))
listener!({ type: 'ACTION', payload: JSON.stringify({ type: '__setState', state: null }) })
console.log('case 1, state after message:', JSON.stringify(s1.getState()))

// Case 2: with `store` option, message {"type":"__setState"} (no state)
const s2 = createStore(devtools(() => ({ count: 1 }), { enabled: true, name: 'app', store: 'counter' }))
try {
  listener!({ type: 'ACTION', payload: JSON.stringify({ type: '__setState' }) })
  console.log('case 2: no error, state:', JSON.stringify(s2.getState()))
} catch (e) {
  console.log('case 2 threw:', (e as Error).constructor.name, (e as Error).message)
}
