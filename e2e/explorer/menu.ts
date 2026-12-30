/** The View menu: every choice about how the page looks and behaves, in one place. */
import { h } from './dom'
import { icon } from './icons'
import { change, DEFAULTS, onSettings, type Settings, settings } from './settings'
import { SPEEDS } from './transport'

type Flag = 'descriptions' | 'focus' | 'follow' | 'stopOnFailure' | 'showPassed'
type Choice = 'theme' | 'density' | 'speed' | 'parallel'

const KEYS: readonly (readonly [string, string])[] = [
  ['Up, Down', 'Move between steps or cases'],
  ['Left, Right', 'Fold or unfold a child wizard'],
  ['Enter', 'Select'],
  ['Escape', 'Clear'],
  ['/', 'Find a step, or filter workflows'],
  [', and .', 'Step back and forward'],
  ['P', 'Play or pause'],
  ['C', 'Compare the focused case'],
  ['Ctrl K', 'Search everything'],
]

function choice<K extends Choice>(name: K, label: string, options: [Settings[K], string][]) {
  const inputs = options.map(([value, text]) => {
    const input = h('input', {
      type: 'radio',
      name,
      value: String(value),
      change: () => change({ [name]: value } as Partial<Settings>),
    })
    return { value, input, element: h('label', {}, input, h('span', {}, text)) }
  })
  const update = () => {
    for (const { value, input } of inputs) input.checked = value === settings()[name]
  }
  const element = h(
    'fieldset',
    { class: 'menu-row' },
    h('legend', {}, label),
    h('div', { class: 'segments' }, ...inputs.map((input) => input.element)),
  )
  return { element, update }
}

function flag(name: Flag, label: string) {
  const input = h('input', {
    type: 'checkbox',
    role: 'switch',
    change: () => change({ [name]: input.checked }),
  })
  const update = () => {
    input.checked = settings()[name]
    // One line per step leaves no room for a description.
    if (name === 'descriptions') input.disabled = settings().density === 'compact'
  }
  return { element: h('label', { class: 'menu-row' }, h('span', {}, label), input), update }
}

export function createMenu() {
  const look = [
    choice('theme', 'Theme', [
      ['auto', 'System'],
      ['light', 'Light'],
      ['dark', 'Dark'],
    ]),
    choice('density', 'Density', [
      ['comfortable', 'Comfortable'],
      ['compact', 'Compact'],
    ]),
    flag('descriptions', 'Step descriptions'),
    flag('focus', 'Focus the path of a step'),
    flag('follow', 'Follow the run'),
  ]
  const runs = [
    choice(
      'speed',
      'Replay speed',
      SPEEDS.map((value) => [value, `${value}x`]),
    ),
    choice('parallel', 'Cases at once', [
      [1, '1'],
      [2, '2'],
      [4, '4'],
      [8, '8'],
    ]),
    flag('stopOnFailure', 'Stop at the first failure'),
    flag('showPassed', 'Show passed cases'),
  ]
  const { leftWidth, rightWidth, leftOpen, rightOpen, ...defaults } = DEFAULTS
  const panel = h(
    'div',
    { id: 'view-menu', class: 'menu', popover: 'auto', role: 'dialog', 'aria-label': 'View' },
    ...look.map((row) => row.element),
    h('hr'),
    ...runs.map((row) => row.element),
    h('hr'),
    h(
      'details',
      {},
      h('summary', {}, 'Keyboard'),
      h('dl', {}, ...KEYS.flatMap(([key, text]) => [h('dt', {}, key), h('dd', {}, text)])),
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'button button-line',
        click: () => change({ ...defaults, leftWidth, rightWidth, leftOpen, rightOpen }),
      },
      'Reset to defaults',
    ),
  )
  const update = () => {
    for (const row of [...look, ...runs]) row.update()
  }
  update()
  onSettings(update)
  document.body.append(panel)
  return h(
    'button',
    {
      type: 'button',
      class: 'button button-line view-button',
      popovertarget: 'view-menu',
      'aria-label': 'View',
    },
    icon('settings'),
    h('span', {}, 'View'),
  )
}
