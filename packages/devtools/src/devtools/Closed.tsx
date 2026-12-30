import { type ReactElement, useEffect, useRef } from 'react'
import { useGraph } from '../hooks/use-graph'
import type { Settings } from '../settings/use-settings'
import { Root } from '../ui/Root'
import type { DevtoolsProps } from './Devtools'
import { useScene } from './use-scene'

/** The closed panel: a dot and the sentence that answers the question. */
export function Closed({
  settings: { view },
  takesFocus,
  onOpen,
  ...props
}: DevtoolsProps & {
  readonly settings: Settings
  /** The reader just closed the panel, so the keyboard continues here. */
  readonly takesFocus: boolean
  readonly onOpen: () => void
}): ReactElement {
  const { hotkey = 'ctrl+shift+d' } = props
  const { headline } = useScene(props.source, useGraph(props), props.redact)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (takesFocus) button.current?.focus()
  }, [takesFocus])
  return (
    <Root part="owd-devtools" theme={view.theme}>
      <button
        ref={button}
        type="button"
        className="owd-open"
        data-position={view.position}
        data-tone={headline.tone}
        onClick={onOpen}
        title={`${headline.text}${hotkey === false ? '' : ` (${hotkey})`}`}
      >
        <span>{headline.text}</span>
      </button>
    </Root>
  )
}
