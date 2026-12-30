/** One object of settings: the defaults, what the reader changed, and what the app fixed. */

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useStable } from '../hooks/use-stable'
import { createViewStore } from './store'
import { DEFAULT_VIEW, type DevtoolsView, rememberable } from './view'

export interface SettingsProps {
  readonly view?: Partial<DevtoolsView>
  readonly defaultView?: Partial<DevtoolsView>
  readonly onViewChange?: (view: DevtoolsView) => void
  readonly storageKey?: string | false
}

export interface Settings {
  readonly view: DevtoolsView
  readonly change: (change: Partial<DevtoolsView>) => void
  readonly reset: () => void
  readonly isDefault: boolean
}

const NOTHING: Partial<DevtoolsView> = {}
/** A server has no storage, and hydration has to match what it rendered. */
const onServer = () => NOTHING

export function useSettings(props: SettingsProps): Settings {
  const { storageKey = 'openwizard-devtools' } = props
  const store = useMemo(() => createViewStore(storageKey), [storageKey])
  const changes = useSyncExternalStore(store.subscribe, store.get, onServer)
  const base = useStable({ ...DEFAULT_VIEW, ...props.defaultView })
  const view = useStable({ ...base, ...changes, ...props.view })
  const latest = useRef({ view, props })
  useEffect(() => {
    latest.current = { view, props }
  })

  const change = useCallback(
    (patch: Partial<DevtoolsView>) => {
      const { props, view } = latest.current
      const next = { ...view, ...patch }
      // A second change before the next render builds on this one.
      latest.current = { props, view: next }
      const isOwn = ([key]: [string, unknown]) => !Object.hasOwn(props.view ?? {}, key)
      store.set(Object.fromEntries(Object.entries(patch).filter(isOwn)))
      props.onViewChange?.(next)
    },
    [store],
  )
  const reset = useCallback(
    () => change({ ...rememberable(base), open: latest.current.view.open }),
    [change, base],
  )
  const isDefault = useMemo(
    () =>
      JSON.stringify(rememberable({ ...view, open: base.open })) ===
      JSON.stringify(rememberable(base)),
    [view, base],
  )
  return { view, change, reset, isDefault }
}
