/** The options of the panel that this page lets a reader try, and the code for each one. */
import type { DevtoolsProps, DevtoolsView } from '@openwizard/devtools'

export interface Options {
  readonly position: DevtoolsView['position'] | ''
  readonly density: DevtoolsView['density'] | ''
  readonly theme: DevtoolsView['theme'] | ''
  readonly hasRetry: boolean
  readonly isRedacted: boolean
  readonly hasValues: boolean
  readonly isForgetful: boolean
  readonly isBranded: boolean
}

export const NO_OPTIONS: Options = {
  position: '',
  density: '',
  theme: '',
  hasRetry: true,
  isRedacted: false,
  hasValues: false,
  isForgetful: false,
  isBranded: false,
}

/** Hides the card number and the mail address wherever they turn up. */
export const hidePersonal = (key: string, value: unknown) =>
  key === 'card' || key === 'email' || key === 'sentTo' || key === 'mailed' ? 'hidden' : value

/** The settings the page holds. The reader keeps the rest. */
export function heldView({ position, density, theme }: Options): Partial<DevtoolsView> {
  return {
    ...(position === '' ? {} : { position }),
    ...(density === '' ? {} : { density }),
    ...(theme === '' ? {} : { theme }),
  }
}

export const propsOf = (options: Options): Partial<DevtoolsProps> => ({
  view: heldView(options),
  ...(options.isRedacted ? { redact: hidePersonal } : {}),
  ...(options.isForgetful ? { storageKey: false } : {}),
})

/** The JSX that gives the panel on this page. */
export function codeOf(options: Options): string {
  const held = Object.entries(heldView(options)).map(([key, value]) => `${key}: '${value}'`)
  const lines = [
    'source={run}',
    'context={context}',
    held.length > 0 && `view={{ ${held.join(', ')} }}`,
    options.hasRetry && 'actions={retryButton}',
    options.hasValues && 'renderValue={asTable}',
    options.isRedacted && 'redact={hidePersonal}',
    options.isForgetful && 'storageKey={false}',
  ].filter(Boolean)
  const css = options.isBranded ? '\n\n.owd { --owd-run: #7c3aed; --owd-radius: 3px }' : ''
  return `<Devtools\n${lines.map((line) => `  ${line}`).join('\n')}\n/>${css}`
}
