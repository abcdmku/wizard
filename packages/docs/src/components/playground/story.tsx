import { Fragment, useEffect, useRef } from 'react'
import { span } from './answers'
import type { Print } from './recorder'
import type { RunnerSnapshot } from './runner'
import { SentenceText } from './sentence-text'

/** A shorter pause is only the machine at work. */
const LONG_PAUSE_MS = 100

function Prints({
  prints,
  isAhead,
}: {
  readonly prints: readonly Print[]
  readonly isAhead: boolean
}) {
  return prints.map((print) => (
    <li key={print.id} className="play-story-print" data-ahead={isAhead ? '' : undefined}>
      <pre data-error={print.isError ? '' : undefined}>{print.text}</pre>
    </li>
  ))
}

interface StoryProps {
  readonly snapshot: RunnerSnapshot
  readonly position: number
  readonly onShow: (position: number) => void
  /** Whether to list what the code printed. */
  readonly hasPrints: boolean
  readonly onTogglePrints: () => void
}

/** Everything that happened, in order: what each step did, what the code printed, the result. */
export function Story({ snapshot, position, onShow, hasPrints, onTogglePrints }: StoryProps) {
  const { moments, status } = snapshot
  const prints = hasPrints ? snapshot.prints : []
  const list = useRef<HTMLOListElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: the current row moves when these change
  useEffect(() => {
    const box = list.current
    const row = box?.querySelector<HTMLElement>('[aria-current]')
    if (!box || !row) return
    // The last moment also shows what the code printed after it.
    const isLast = position === moments.length - 1
    const top = isLast ? box.scrollHeight : row.offsetTop - box.clientHeight / 2
    box.scrollTo({ top })
  }, [position, moments.length, prints.length])

  const isEmpty = moments.length === 0 && prints.length === 0
  return (
    <section className="play-story" aria-label="What happened">
      <header>
        <h2>Events</h2>
        <button type="button" aria-pressed={hasPrints} onClick={onTogglePrints}>
          Console output
        </button>
      </header>
      {isEmpty && (
        <p className="play-story-empty">
          {status === 'done'
            ? 'The code ran, and it created no run and printed nothing.'
            : 'Every step the run takes will be written here, with what your code prints.'}
        </p>
      )}
      <ol ref={list}>
        <Prints prints={prints.filter(({ after }) => after === 0)} isAhead={false} />
        {moments.map(({ id, sentence, gap }, index) => {
          const isAhead = index > position
          return (
            <Fragment key={id}>
              {gap >= LONG_PAUSE_MS && (
                <li className="play-story-gap" data-ahead={isAhead ? '' : undefined}>
                  {span(gap)} later
                </li>
              )}
              <li
                className="play-story-moment"
                data-tone={sentence.tone}
                data-ahead={isAhead ? '' : undefined}
                aria-current={index === position ? 'step' : undefined}
              >
                {/* The slider reaches every moment by keyboard, so these need no tab stops. */}
                <button type="button" tabIndex={-1} onClick={() => onShow(index)}>
                  <SentenceText sentence={sentence} />
                </button>
              </li>
              <Prints
                prints={prints.filter(({ after }) => after === index + 1)}
                isAhead={isAhead}
              />
            </Fragment>
          )
        })}
      </ol>
    </section>
  )
}
