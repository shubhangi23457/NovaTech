import { useSyncExternalStore } from 'react';

/**
 * A tiny global store with the same API as Zustand's `create()`:
 *
 *   const useCounter = create((set, get) => ({ count: 0, inc: () => set((s) => ({ count: s.count + 1 })) }));
 *   const count = useCounter((s) => s.count);      // in a component
 *   useCounter.getState().inc();                   // outside React
 *
 * It is built on React's own `useSyncExternalStore`, so components re-render only when the value
 * their selector returns changes. To use the real library later: `npm i zustand`, then replace
 * `import { create } from './createStore.js'` with `import { create } from 'zustand'`.
 * Rule (same as Zustand v5): a selector must return a stable value, so select a field,
 * not a freshly built object or array.
 */
export function create(initializer) {
  let state;
  const listeners = new Set();

  const getState = () => state;
  const setState = (partial) => {
    const next = typeof partial === 'function' ? partial(state) : partial;
    if (next == null || Object.is(next, state)) return;
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  state = initializer(setState, getState);

  function useStore(selector = (s) => s) {
    return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
  }
  return Object.assign(useStore, { getState, setState, subscribe });
}
