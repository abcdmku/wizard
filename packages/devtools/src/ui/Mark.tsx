import type { ReactElement } from 'react'

// The small-size artwork has wider spaces between the bands.
const BANDS =
  'M7.9167 23C24.9167 18 30 0 50 0A50 50 0 0 1 73.7487 6H60C28 6 36 36 4 36H2A50 50 0 0 1 7.9167 23Z M.2506 45H7C39 45 31 15 63 15H85.7071A50 50 0 0 1 96.6476 32H80C47 32 50 59 17 59H.8167A50 50 0 0 1 .2506 45Z'

/** The OpenWizard mark, in front of the name of what the reader looks at. */
export const Mark = (): ReactElement => (
  <svg className="owd-mark" viewBox="0 0 100 100" width="18" height="18" aria-hidden="true">
    <path d={BANDS} />
    <path d={BANDS} transform="rotate(180 50 50)" />
  </svg>
)
