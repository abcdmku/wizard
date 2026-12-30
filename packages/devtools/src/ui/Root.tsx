import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  useMemo,
} from 'react'
import { themeAttribute } from '../theme'
import type { DevtoolsTheme } from '../types'
import { type ValueRules, ValuesContext } from '../values/context'

export interface RootProps extends ValueRules {
  /** The class of the part. */
  readonly part: string
  readonly theme?: DevtoolsTheme | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void
  readonly children: ReactNode
}

/** The element every exported part starts with. It holds the theme and the rules for values. */
export function Root(props: RootProps): ReactElement {
  const { redact, renderValue } = props
  const rules = useMemo(() => ({ redact, renderValue }), [redact, renderValue])
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a shortcut for the controls inside
    <div
      className={['owd', props.part, props.className].filter(Boolean).join(' ')}
      data-theme={themeAttribute(props.theme)}
      style={props.style}
      onKeyDown={props.onKeyDown}
    >
      <ValuesContext.Provider value={rules}>{props.children}</ValuesContext.Provider>
    </div>
  )
}
