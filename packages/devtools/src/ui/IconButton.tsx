import { type ReactElement, useEffect, useState } from 'react'
import { Icon, type IconName } from './Icon'

export function IconButton({
  icon,
  label,
  isOn,
  isDisabled = false,
  onPress,
}: {
  readonly icon: IconName
  /** What it does, for the tooltip and for a screen reader. */
  readonly label: string
  /** Given for a button that stays pressed. */
  readonly isOn?: boolean
  readonly isDisabled?: boolean
  readonly onPress: () => void
}): ReactElement {
  return (
    <button
      type="button"
      className="owd-icon"
      aria-label={label}
      title={label}
      aria-pressed={isOn}
      disabled={isDisabled}
      onClick={onPress}
    >
      <Icon name={icon} />
    </button>
  )
}

type Outcome = 'copied' | 'refused'

/** Copies text and says so in place, without moving anything. */
export function CopyButton({
  label,
  text,
}: {
  readonly label: string
  readonly text: () => string
}): ReactElement {
  const [outcome, setOutcome] = useState<Outcome>()
  useEffect(() => {
    if (outcome === undefined) return
    const timer = setTimeout(() => setOutcome(undefined), 1_600)
    return () => clearTimeout(timer)
  }, [outcome])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text())
      setOutcome('copied')
    } catch {
      // A page without permission or HTTPS has no clipboard.
      setOutcome('refused')
    }
  }
  const said = { copied: 'Copied', refused: 'The browser did not allow copying' }
  return (
    <IconButton
      icon={outcome === 'copied' ? 'check' : outcome === 'refused' ? 'close' : 'copy'}
      label={outcome === undefined ? label : said[outcome]}
      onPress={copy}
    />
  )
}
