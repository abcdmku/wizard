/** Status icons, shared by lists, tables and maps, and the icons on buttons. */

import { h, svg } from './dom'
import type { StopKind } from './keys'

/** Drawn inside a 14px circle around the origin. */
export const GLYPH: Readonly<Partial<Record<StopKind, string>>> = {
  done: 'M-3 .2L-1 2.2L3 -2',
  failed: 'M-2.2 -2.2L2.2 2.2M2.2 -2.2L-2.2 2.2',
  running: 'M0 -7A7 7 0 0 1 7 0',
  retrying: 'M0 -7A7 7 0 0 1 7 0',
  waiting: 'M0 -3V.3L2 1.8',
  skipped: 'M-2.6 0H2.6',
  undone: 'M2.8 0H-2.8M-.8 -2.2L-3 0L-.8 2.2',
}

export type Status = StopKind | 'idle' | 'queued'

/** A circle whose state can change without replacing it. */
export function statusIcon() {
  const glyph = svg('path')
  const stop = svg('g', { class: 'stop' }, svg('circle', { r: 7 }), glyph)
  const element = svg(
    'svg',
    { class: 'status', width: 16, height: 16, viewBox: '-8 -8 16 16', 'aria-hidden': 'true' },
    stop,
  )
  const set = (status: Status) => {
    if (stop.dataset.state === status) return
    stop.dataset.state = status
    glyph.setAttribute('d', (status !== 'idle' && status !== 'queued' && GLYPH[status]) || '')
  }
  set('idle')
  return { element, set }
}

const PATHS = {
  search: 'M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM10.7 10.7L14 14',
  settings:
    'M2 4.5h6M11.5 4.5H14M2 11.5h2.5M8 11.5h6M9.7 6.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4zM6.3 13.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z',
  left: 'M2.5 3h11v10h-11zM6 3v10',
  right: 'M2.5 3h11v10h-11zM10 3v10',
  play: 'M5 3.2v9.6L12.6 8z',
  pause: 'M5.5 3.5v9M10.5 3.5v9',
  back: 'M11 3.5L5.5 8l5.5 4.5zM4 3.5v9',
  forward: 'M5 3.5L10.5 8 5 12.5zM12 3.5v9',
  close: 'M4 4l8 8M12 4l-8 8',
  copy: 'M5.5 5.5h7v7h-7zM3.5 10.5h-1v-8h8v1',
  again: 'M13 8a5 5 0 1 1-1.6-3.7M13 2.5v3h-3',
  compare: 'M5 3v10M11 3v10M2.5 5.5L5 3l2.5 2.5M8.5 10.5L11 13l2.5-2.5',
} as const

type IconName = keyof typeof PATHS

export const icon = (name: IconName) =>
  svg(
    'svg',
    { class: 'icon', width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': 'true' },
    svg('path', { d: PATHS[name] }),
  )

interface IconButton {
  readonly name: IconName
  readonly label: string
  readonly click: () => void
  /** Shown in the tooltip. */
  readonly keys?: string
  readonly class?: string
}

/** A button without words, which still has a name and a tooltip. */
export function iconButton({ name, label, click, keys, class: extra = '' }: IconButton) {
  return h(
    'button',
    {
      type: 'button',
      class: `icon-button ${extra}`.trim(),
      'aria-label': label,
      title: keys ? `${label} (${keys})` : label,
      click,
    },
    icon(name),
  )
}

export function setIcon(button: HTMLElement, name: IconName, label: string, keys?: string) {
  if (button.getAttribute('aria-label') === label) return
  button.setAttribute('aria-label', label)
  button.title = keys ? `${label} (${keys})` : label
  button.querySelector('.icon path')?.setAttribute('d', PATHS[name])
}
