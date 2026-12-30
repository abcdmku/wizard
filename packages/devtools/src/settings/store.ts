/** What the reader changed, kept in `localStorage` when the browser allows it. */

import { type DevtoolsView, rememberable } from './view'

export interface ViewStore {
  get(): Partial<DevtoolsView>
  set(change: Partial<DevtoolsView>): void
  subscribe(listener: () => void): () => void
}

export function createViewStore(storageKey: string | false): ViewStore {
  let changes: Partial<DevtoolsView> | undefined
  const listeners = new Set<() => void>()
  const get = () => {
    changes ??= read(storageKey)
    return changes
  }
  return {
    get,
    set(change) {
      changes = { ...get(), ...change }
      write(storageKey, changes)
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

function read(storageKey: string | false): Partial<DevtoolsView> {
  if (storageKey === false) return {}
  try {
    return rememberable(JSON.parse(localStorage.getItem(storageKey) ?? '{}'))
  } catch {
    // Storage is blocked, or it holds something else.
    return {}
  }
}

function write(storageKey: string | false, changes: Partial<DevtoolsView>): void {
  if (storageKey === false) return
  try {
    localStorage.setItem(storageKey, JSON.stringify(rememberable(changes)))
  } catch {
    // Storage is blocked or full. The settings still last until the page closes.
  }
}
