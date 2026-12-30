import { useMemo, useSyncExternalStore } from 'react'

function subscribe(listener: () => void) {
  window.addEventListener('resize', listener)
  return () => window.removeEventListener('resize', listener)
}
/** A server cannot know, so it renders for a laptop. */
const onServer = () => '1440 900'
const read = () => `${window.innerWidth} ${window.innerHeight}`

export function useWindowSize(): { readonly width: number; readonly height: number } {
  const size = useSyncExternalStore(subscribe, read, onServer)
  return useMemo(() => {
    const [width = 0, height = 0] = size.split(' ').map(Number)
    return { width, height }
  }, [size])
}
