import type { DevtoolsTheme } from './types'

/** `system` leaves the attribute out, so the stylesheet follows `prefers-color-scheme`. */
export const themeAttribute = (theme: DevtoolsTheme | undefined) =>
  theme === undefined || theme === 'system' ? undefined : theme
