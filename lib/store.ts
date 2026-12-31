import { useSyncExternalStore } from 'react'

/** A tiny shared state. The server always renders the first value. */
export function createStore<T extends object>(first: T) {
  let state = first
  const listeners = new Set<() => void>()
  const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
  return {
    get: () => state,
    set(next: Partial<T>) { state = { ...state, ...next }; listeners.forEach(l => l()) },
    subscribe,
    use: () => useSyncExternalStore(subscribe, () => state, () => first),
  }
}
