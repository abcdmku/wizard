import type { ReactElement } from 'react'

/** Drawn on 16 by 16 with one line width, so they sit together in a bar. */
const PATHS = {
  close: 'M4 4l8 8M12 4l-8 8',
  view: 'M2.5 5h6M11.5 5h2M2.5 11h2M7.5 11h6M10 3.2v3.6M6 9.2v3.6',
  grow: 'M6 2.5H2.5V6M10 2.5h3.5V6M6 13.5H2.5V10M10 13.5h3.5V10',
  shrink: 'M2.5 6H6V2.5M13.5 6H10V2.5M2.5 10H6v3.5M13.5 10H10v3.5',
  play: 'M5 3.2v9.6L12.5 8z',
  pause: 'M5.5 3.5v9M10.5 3.5v9',
  copy: 'M5.5 5.5H13V13H5.5zM10.5 5.5V3H3v7.5h2.5',
  check: 'M3 8.5l3.2 3L13 4.5',
  search: 'M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.3 10.3l3.2 3.2',
  fold: 'M6 4l4 4-4 4',
  follow: 'M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3',
  filter: 'M2.5 4h11M4.5 8h7M6.5 12h3',
  up: 'M4 10l4-4 4 4',
  down: 'M4 6l4 4 4-4',
  refresh: 'M13 8a5 5 0 1 1-1.6-3.7M13 2.5v3h-3',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name }: { readonly name: IconName }): ReactElement {
  return (
    <svg className="owd-svg" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
