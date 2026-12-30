/** How the reader likes the page. Remembered in this browser, and never part of a link. */

export interface Settings {
  theme: 'auto' | 'light' | 'dark'
  density: 'comfortable' | 'compact'
  descriptions: boolean
  focus: boolean
  follow: boolean
  speed: number
  /** Cases at work at the same time. */
  parallel: number
  stopOnFailure: boolean
  showPassed: boolean
  leftWidth: number
  rightWidth: number
  leftOpen: boolean
  rightOpen: boolean
}

export const DEFAULTS: Settings = {
  theme: 'auto',
  density: 'comfortable',
  descriptions: true,
  focus: true,
  follow: true,
  speed: 1,
  parallel: 4,
  stopOnFailure: false,
  showPassed: true,
  leftWidth: 320,
  rightWidth: 380,
  leftOpen: true,
  rightOpen: true,
}

const KEY = 'openwizard-tests'

function read(): Settings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const known = Object.entries(saved ?? {}).filter(
      ([name, value]) => typeof value === typeof DEFAULTS[name as keyof Settings],
    )
    return { ...DEFAULTS, ...Object.fromEntries(known) }
  } catch {
    return { ...DEFAULTS }
  }
}

let current = read()
const listeners = new Set<() => void>()

export const settings = (): Readonly<Settings> => current

export function onSettings(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function apply() {
  const { dataset } = document.documentElement
  dataset.theme = current.theme
  dataset.density = current.density
}

export function change(next: Partial<Settings>) {
  current = { ...current, ...next }
  apply()
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // A private window may refuse. The setting still holds until the page closes.
  }
  for (const listener of [...listeners]) listener()
}

apply()
