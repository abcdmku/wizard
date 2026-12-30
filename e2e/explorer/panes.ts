/** Two side panes that can be resized and folded. The map takes what is left. */
import { h, mark } from './dom'
import { iconButton, setIcon } from './icons'
import { change, DEFAULTS, settings } from './settings'

type Side = 'left' | 'right'

const SMALLEST = 240
const LARGEST = 640
const STEP = 24

const clamp = (width: number) => Math.round(Math.max(SMALLEST, Math.min(LARGEST, width)))

const NAMES = {
  left: { width: 'leftWidth', open: 'leftOpen', label: 'tests' },
  right: { width: 'rightWidth', open: 'rightOpen', label: 'details' },
} as const

/** The line between two panes. Drag it, use the arrow keys, or press twice to reset it. */
export function createSplitter(side: Side): HTMLElement {
  const { width, label } = NAMES[side]
  const element = h('div', {
    class: `splitter splitter-${side}`,
    role: 'separator',
    tabindex: 0,
    'aria-orientation': 'vertical',
    'aria-label': `Resize ${label}`,
    'aria-valuemin': SMALLEST,
    'aria-valuemax': LARGEST,
  })
  const resize = (next: number) => change({ [width]: clamp(next) })
  const grow = (pixels: number) => resize(settings()[width] + (side === 'left' ? pixels : -pixels))
  element.addEventListener('pointerdown', (event) => {
    event.preventDefault()
    element.setPointerCapture(event.pointerId)
    const start = event.clientX
    const before = settings()[width]
    const move = ({ clientX }: PointerEvent) => {
      const moved = clientX - start
      resize(before + (side === 'left' ? moved : -moved))
    }
    element.addEventListener('pointermove', move)
    element.addEventListener(
      'lostpointercapture',
      () => element.removeEventListener('pointermove', move),
      { once: true },
    )
  })
  element.addEventListener('dblclick', () => resize(DEFAULTS[width]))
  element.addEventListener('keydown', (event) => {
    const pixels = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key]
    if (!pixels) return
    event.preventDefault()
    grow(pixels)
  })
  return element
}

export function createPaneToggle(side: Side): HTMLButtonElement {
  const { open } = NAMES[side]
  return iconButton({
    name: side,
    label: '',
    class: 'pane-toggle',
    click: () => change({ [open]: !settings()[open] }),
  })
}

/** Write the widths to the element that lays out the panes. */
export function applyPanes(
  element: HTMLElement,
  splitters: Record<Side, HTMLElement>,
  toggles: Record<Side, HTMLButtonElement>,
) {
  for (const side of ['left', 'right'] as const) {
    const { width, open, label } = NAMES[side]
    const isOpen = settings()[open]
    element.style.setProperty(`--${side}`, `${settings()[width]}px`)
    mark(element, `data-${side}-closed`, !isOpen)
    mark(splitters[side], 'aria-valuenow', String(settings()[width]))
    setIcon(toggles[side], side, `${isOpen ? 'Hide' : 'Show'} ${label}`)
    mark(toggles[side], 'aria-pressed', String(isOpen))
  }
}
