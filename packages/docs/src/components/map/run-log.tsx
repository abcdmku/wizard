import { useEffect, useRef } from 'react'
import type { LogLine } from './use-flow-run'

/** The events of a run. It follows the newest line until the reader scrolls up. */
export function RunLog({ lines }: { readonly lines: readonly LogLine[] }) {
  const list = useRef<HTMLOListElement>(null)
  const isFollowing = useRef(true)
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new line scrolls the list
  useEffect(() => {
    if (isFollowing.current) list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [lines.length])
  return (
    <ol
      className="log"
      ref={list}
      aria-label="Run events"
      onScroll={({ currentTarget: box }) => {
        isFollowing.current = box.scrollHeight - box.scrollTop - box.clientHeight < 24
      }}
    >
      {lines.length === 0 && <li className="log-empty">Events appear here once it runs.</li>}
      {lines.map(({ id, at, text, isFault }) => (
        <li key={id} data-fault={isFault ? '' : undefined}>
          <time>{at}</time>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  )
}
