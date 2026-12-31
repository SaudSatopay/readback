/** The camera move that joins two screens. Each one has its own animation in app/motion.css. */
export type Move = 'read' | 'open' | 'back'

/** A tiny store outside React, so that plain functions can change it. */
export function createStore<T extends object>(first: T) {
  let state = first
  const listeners = new Set<(move?: Move) => void>()
  return {
    first,
    get: () => state,
    /** With a `move`, the screen changes as one animated shot. Without one, it changes at once. */
    set(next: Partial<T>, move?: Move) { state = { ...state, ...next }; listeners.forEach(l => l(move)) },
    subscribe(l: (move?: Move) => void) { listeners.add(l); return () => { listeners.delete(l) } },
  }
}
