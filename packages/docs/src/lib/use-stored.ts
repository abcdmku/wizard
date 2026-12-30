/** Settings a reader changed, kept in their browser. */
import { useCallback, useLayoutEffect, useState } from 'react'

const PREFIX = 'ow-view:'

/**
 * Runs in the head. A page whose first paint would be replaced at once, because of a saved setting
 * or the example named in the address, stays blank until `useStored` has applied it. Without this
 * the static page would show first and then jump.
 */
export const holdBootScript = `(function(){try{var h=/[?&]example=/.test(location.search);for(var i=0;!h&&i<localStorage.length;i++)h=localStorage.key(i).indexOf('${PREFIX}')===0;if(!h)return;var c=document.documentElement.classList;c.add('hold');setTimeout(function(){c.remove('hold')},2500)}catch(e){}})();`

const useBrowserLayoutEffect = typeof window === 'undefined' ? () => undefined : useLayoutEffect

function read<T extends object>(key: string, defaults: T): T {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PREFIX + key) ?? '{}')
    if (typeof saved !== 'object' || saved === null) return defaults
    // Keep only settings that still exist and still have the same type.
    const known = Object.entries(saved).filter(
      ([name, value]) => name in defaults && typeof value === typeof defaults[name as keyof T],
    )
    return { ...defaults, ...Object.fromEntries(known) }
  } catch {
    return defaults
  }
}

export interface Stored<T> {
  readonly value: T
  readonly change: (patch: Partial<T>) => void
  readonly reset: () => void
  readonly isDefault: boolean
}

/** The static page renders the defaults. Saved settings apply before the browser paints again. */
export function useStored<T extends object>(key: string, defaults: T): Stored<T> {
  const [value, setValue] = useState(defaults)

  useBrowserLayoutEffect(() => {
    setValue(read(key, defaults))
    const frame = requestAnimationFrame(() => document.documentElement.classList.remove('hold'))
    return () => cancelAnimationFrame(frame)
  }, [key, defaults])

  const change = useCallback(
    (patch: Partial<T>) =>
      setValue((last) => {
        const next = { ...last, ...patch }
        try {
          localStorage.setItem(PREFIX + key, JSON.stringify(next))
        } catch {
          // Storage can be blocked. The setting still holds until the page closes.
        }
        return next
      }),
    [key],
  )
  const reset = useCallback(() => {
    try {
      localStorage.removeItem(PREFIX + key)
    } catch {
      // Nothing was stored.
    }
    setValue(defaults)
  }, [key, defaults])

  const isDefault = JSON.stringify(value) === JSON.stringify(defaults)
  return { value, change, reset, isDefault }
}
