/** Keeps only the rows in view in the document, and never moves the ones being read. */

import { type UIEvent, useEffect, useRef, useState } from 'react'

export const ROW_HEIGHT = 26
const OVERSCAN = 10
const FALLBACK_HEIGHT = 240

/** Follows the newest row while the reader is at the end, and brings a selected row into view. */
export function useWindowedRows(count: number, selected: number) {
  const box = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  const [height, setHeight] = useState(FALLBACK_HEIGHT)
  const isAtEnd = useRef(true)
  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = event.currentTarget
    setTop(scrollTop)
    setHeight(clientHeight || FALLBACK_HEIGHT)
    isAtEnd.current = scrollTop + clientHeight >= scrollHeight - ROW_HEIGHT
  }
  useEffect(() => {
    const element = box.current
    if (element === null || selected >= 0 || count === 0) return
    if (isAtEnd.current) element.scrollTop = element.scrollHeight
  }, [count, selected])
  useEffect(() => {
    const element = box.current
    if (element === null || selected < 0) return
    const row = selected * ROW_HEIGHT
    const { scrollTop, clientHeight } = element
    const isVisible = row >= scrollTop && row + ROW_HEIGHT <= scrollTop + clientHeight
    if (!isVisible) element.scrollTop = Math.max(0, row - clientHeight / 2)
  }, [selected])
  return {
    box,
    onScroll,
    start: Math.min(Math.max(0, Math.floor(top / ROW_HEIGHT) - OVERSCAN), Math.max(0, count - 1)),
    end: Math.min(count, Math.ceil((top + height) / ROW_HEIGHT) + OVERSCAN),
  }
}
