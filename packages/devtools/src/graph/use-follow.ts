/** Keeps a step in view while the run moves, until the reader scrolls. */

import { type RefObject, useEffect, useState } from 'react'

export function useFollow(
  box: RefObject<HTMLElement | null>,
  target: string | null,
  isOn: boolean,
) {
  const [isPaused, setPaused] = useState(false)
  const isFollowing = isOn && !isPaused
  useEffect(() => {
    if (isFollowing && target !== null) reveal(box.current, target)
  }, [box, isFollowing, target])
  return {
    isPaused: isOn && isPaused,
    resume: () => setPaused(false),
    /** The reader moved the map themselves. */
    pause: () => {
      const element = box.current
      if (element !== null && element.scrollHeight > element.clientHeight) setPaused(true)
    },
  }
}

export const rowsOf = (box: HTMLElement): HTMLElement[] => [
  ...box.querySelectorAll<HTMLElement>('[data-step]'),
]

/** Scrolls the map, and never the page. A step in a folded child wizard shows the wizard. */
export function reveal(box: HTMLElement | null, key: string): void {
  if (box === null) return
  const rows = new Map(rowsOf(box).map((row) => [row.dataset.step, row]))
  let row = rows.get(key)
  for (let inner = key; row === undefined && inner.includes('/'); row = rows.get(inner))
    inner = inner.slice(0, inner.lastIndexOf('/'))
  if (row === undefined) return
  const top = row.offsetTop
  const bottom = top + row.offsetHeight
  // One more row than needed shows what comes before or after the step.
  if (top < box.scrollTop) box.scrollTop = Math.max(0, top - row.offsetHeight)
  else if (bottom > box.scrollTop + box.clientHeight)
    box.scrollTop = bottom + row.offsetHeight - box.clientHeight
}
