import type { ReactElement, ReactNode } from 'react'
import { CopyButton } from '../ui/IconButton'
import { Mark } from '../ui/Mark'
import type { Headline } from '../words/headline'
import { statusWord } from './chip'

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
        <Mark />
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
