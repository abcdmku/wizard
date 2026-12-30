import type { ReactElement, ReactNode } from 'react'
import { CopyButton } from '../ui/IconButton'
import type { Headline } from '../words/headline'
import { statusWord } from './chip'

// The small-size artwork has wider spaces between the bands.
const bands =
  'M7.9167 23C24.9167 18 30 0 50 0A50 50 0 0 1 73.7487 6H60C28 6 36 36 4 36H2A50 50 0 0 1 7.9167 23Z M.2506 45H7C39 45 31 15 63 15H85.7071A50 50 0 0 1 96.6476 32H80C47 32 50 59 17 59H.8167A50 50 0 0 1 .2506 45Z'

/** Which run this is, where it stands and why. One line when there is room. */
export function Header({
  name,
  id,
  status,
  headline,
  children,
}: {
  readonly name: string
  readonly id: string
  readonly status: string | undefined
  readonly headline: Headline
  /** Buttons at the end. */
  readonly children: ReactNode
}): ReactElement {
  return (
    <header className="owd-head">
      <div className="owd-title">
        <svg className="owd-mark" viewBox="0 0 100 100" width="18" height="18" aria-hidden="true">
          <path d={bands} />
          <path d={bands} transform="rotate(180 50 50)" />
        </svg>
        <strong title={name}>{name}</strong>
        {id !== '' && (
          <>
            <code title={id}>{id}</code>
            <CopyButton label="Copy the run id" text={() => id} />
          </>
        )}
      </div>
      <div className="owd-now">
        <span className="owd-chip" data-tone={headline.tone}>
          {statusWord(status)}
        </span>
        <p className="owd-answer" role="status" title={headline.text}>
          {headline.text}
        </p>
        <p className="owd-more" title={headline.detail}>
          {headline.detail}
        </p>
      </div>
      <div className="owd-actions">{children}</div>
    </header>
  )
}
