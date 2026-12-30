/** Under the map: play, step and scrub through what happened. */
import { h, isTyping, mark, setLine, setText } from './dom'
import { iconButton, setIcon } from './icons'
import type { Player } from './player'
import { change, settings } from './settings'

export const SPEEDS = [0.5, 1, 2, 4]

export function createTransport(player: Player) {
  const at = h('span', { class: 'moment-at' })
  const text = h('span', { class: 'moment-text' })
  const back = iconButton({
    name: 'back',
    label: 'Step back',
    keys: ',',
    click: () => player.seek(player.position - 1),
  })
  const play = iconButton({ name: 'play', label: 'Play', keys: 'P', click: () => player.toggle() })
  const forward = iconButton({
    name: 'forward',
    label: 'Step forward',
    keys: '.',
    click: () => player.seek(player.position + 1),
  })
  const scrubber = h('input', {
    type: 'range',
    min: 0,
    step: 1,
    'aria-label': 'Moment',
    input: () => player.seek(scrubber.valueAsNumber),
  })
  const place = h('span', { class: 'moment-place' })
  const speed = h(
    'select',
    {
      class: 'speed',
      'aria-label': 'Replay speed',
      title: 'Replay speed',
      change: () => change({ speed: Number(speed.value) }),
    },
    ...SPEEDS.map((value) => h('option', { value }, `${value}x`)),
  )
  const element = h(
    'section',
    { class: 'transport', 'aria-label': 'Replay' },
    h('p', { class: 'moment' }, at, text),
    h('div', { class: 'transport-controls' }, back, play, forward, scrubber, place, speed),
  )

  /** `idle` is what to say while there is nothing to replay. */
  const update = (idle: string) => {
    const { moments, position, isPlaying } = player
    const isEmpty = !moments.length
    const moment = moments[position - 1]
    mark(element, 'data-empty', isEmpty)
    setText(at, moment?.at ?? '')
    setLine(text, moment?.text ?? (isEmpty ? idle : 'Before the first step'))
    if (Number(scrubber.max) !== moments.length) scrubber.max = String(moments.length)
    scrubber.value = String(position)
    scrubber.style.setProperty('--done', `${(position / Math.max(1, moments.length)) * 100}%`)
    scrubber.setAttribute('aria-valuetext', moment?.text ?? 'Start')
    setText(place, isEmpty ? '' : `${position} / ${moments.length}`)
    setIcon(play, isPlaying ? 'pause' : 'play', isPlaying ? 'Pause' : 'Play', 'P')
    back.disabled = isEmpty || position === 0
    forward.disabled = isEmpty || position === moments.length
    for (const control of [play, scrubber]) control.disabled = isEmpty
    speed.value = String(settings().speed)
  }

  const onKey = (event: KeyboardEvent) => {
    if (isTyping(event) || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === ',') player.seek(player.position - 1)
    else if (event.key === '.') player.seek(player.position + 1)
    else if (event.key === 'p') player.toggle()
    else return
    event.preventDefault()
  }
  return { element, update, onKey }
}
