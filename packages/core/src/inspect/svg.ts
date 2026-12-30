/**
 * `toSVG(graph)` — a flow map as one SVG file, with a label beside every stop. It carries its own
 * background, system fonts and a dark variant, so it fits a pull request, a README and a slide.
 *
 * @packageDocumentation
 */

import { type FlowMap, type FlowMapOptions, type FlowMapStop, toFlowMap } from './map'
import { sentence } from './map-notes'
import type { Manifest } from './types'

const EDGE = 28
const LANE = 24

/** What `toSVG` draws. Every option has a default that suits a pull request. @public */
export interface SVGOptions {
  /** `auto` follows the reader's system. Defaults to `auto`. */
  readonly theme?: 'auto' | 'light' | 'dark'
  /** Width of the picture in pixels, at least 360. The height follows from it. Defaults to 800. */
  readonly width?: number
  /** Show the wizard's name and description above the map. Defaults to `true`. */
  readonly heading?: boolean
  /** Show each step's description. Without them the rows are closer together. Defaults to `true`. */
  readonly descriptions?: boolean
  /** Run paths of child wizards to draw as a single stop, such as `[['shipping']]`. */
  readonly collapsed?: FlowMapOptions['collapsed']
}

const SHAPES = `.line{fill:none;stroke-width:1.5}.maybe{stroke-dasharray:3 3.5}.stop{stroke-width:1.5}.child{fill-opacity:.03}`
const LIGHT = `.bg{fill:#fff;stroke:#e4e4e7}.ink{fill:#09090b}.muted{fill:#60606a}.child{fill:#09090b}.line{stroke:#b4b4bd}.stop{fill:#fff;stroke:#8e8e99}.end{fill:#8e8e99}`
const DARK = `.bg{fill:#0a0a0a;stroke:#232326}.ink{fill:#fafafa}.muted{fill:#94949f}.child{fill:#fafafa}.line{stroke:#55555e}.stop{fill:#0a0a0a;stroke:#7c7c87}.end{fill:#7c7c87}`
const THEMES = {
  auto: `${LIGHT}@media(prefers-color-scheme:dark){${DARK}}`,
  light: LIGHT,
  dark: DARK,
}

interface Sheet {
  readonly width: number
  readonly row: number
  readonly descriptions: boolean
}

/**
 * Draw a manifest as a standalone SVG. A solid line always runs. A dashed line runs only when a
 * hook, a timeout or a failure selects it. A filled stop can be the result of the run.
 * @public
 */
export function toSVG(graph: Manifest, options: SVGOptions = {}): string {
  const { theme = 'auto', heading = true, descriptions = true, collapsed } = options
  const width = Math.max(360, options.width ?? 800)
  const sheet: Sheet = { width, descriptions, row: descriptions ? 54 : 36 }
  const map = toFlowMap(graph, {
    row: sheet.row,
    lane: LANE,
    ...(collapsed === undefined ? {} : { collapsed }),
  })
  const room = width - EDGE * 2
  const intro = heading && graph.description ? wrap(graph.description, room, 14, 3) : []
  const top = heading ? 58 + intro.length * 21 : 14
  const height = top + map.height + 16
  // A semibold letter is about 0.6 em wide, so a long name shrinks instead of leaving the picture.
  const size = Math.min(18, Math.floor(room / (graph.name.length * 0.6)))
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" font-family="Geist, Inter, system-ui, -apple-system, 'Segoe UI', sans-serif">`,
    `<title>${xml(graph.name)}</title>`,
    `<style>${SHAPES}${THEMES[theme]}</style>`,
    `<rect class="bg" x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="12"/>`,
    ...(heading
      ? [
          `<text class="ink" x="${EDGE}" y="41" font-size="${size}" font-weight="600">${xml(graph.name)}</text>`,
        ]
      : []),
    ...intro.map(
      (text, i) =>
        `<text class="muted" x="${EDGE}" y="${64 + i * 21}" font-size="14">${text}</text>`,
    ),
    `<g transform="translate(${EDGE - 5} ${top})">`,
    ...childPanels(map, sheet),
    ...lines(map),
    ...map.stops.map((stop) => label(stop, map.width + 12, sheet)),
    '</g>',
    '</svg>',
    '',
  ].join('\n')
}

function childPanels(map: FlowMap, { width, row }: Sheet): string[] {
  return map.children.map(({ firstRow, lastRow, lane }) => {
    const x = lane * LANE
    const height = (lastRow - firstRow + 1) * row
    return `<rect class="child" x="${x}" y="${firstRow * row}" width="${width - EDGE + 4 - x}" height="${height}"/>`
  })
}

function lines(map: FlowMap): string[] {
  const draw = (name: string, optional: boolean) => {
    const tracks = map.tracks.filter(({ choice, loop }) => Boolean(choice || loop) === optional)
    return tracks.length ? [`<path class="${name}" d="${tracks.map(({ d }) => d).join('')}"/>`] : []
  }
  return [...draw('line maybe', true), ...draw('line', false)]
}

function label(stop: FlowMapStop, left: number, { width, descriptions }: Sheet): string {
  const { step, title, notes, x, y } = stop
  const right = width - EDGE * 2 + 5
  const room = right - left
  let about = descriptions ? (step.description ?? '') : ''
  let facts = sentence(notes)
  // Notes that would run into the title open the description instead.
  if (descriptions && title.length * 7.8 + facts.length * 6.6 > room && facts) {
    about = `${facts}. ${about}`
    facts = ''
  }
  const [text] = about ? wrap(about, room, 13, 1) : []
  const first = text === undefined ? y + 5 : y - 4
  return [
    `<circle class="stop${step.completes ? ' end' : ''}" cx="${x}" cy="${y}" r="6.5"/>`,
    `<text class="ink" x="${left}" y="${first}" font-size="14" font-weight="500">${xml(title)}</text>`,
    facts &&
      `<text class="muted" x="${right}" y="${first}" font-size="12.5" text-anchor="end">${xml(facts)}</text>`,
    text !== undefined &&
      `<text class="muted" x="${left}" y="${first + 18}" font-size="13">${text}</text>`,
  ]
    .filter(Boolean)
    .join('')
}

/** SVG has no line breaking. Half an em per character is close enough for system sans fonts. */
function wrap(text: string, width: number, size: number, limit: number): string[] {
  const max = Math.floor(width / (size * 0.5))
  const lines: string[] = []
  let line = ''
  for (const word of text.replace(/\s+/g, ' ').trim().split(' ')) {
    if (line && line.length + word.length + 1 > max) {
      lines.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  lines.push(line)
  if (lines.length > limit) {
    lines.length = limit
    lines[limit - 1] = `${lines[limit - 1]?.replace(/[,.;]?$/, '')}…`
  }
  return lines.map(xml)
}

/** Escape markup, and drop the control characters that no XML file may contain. */
function xml(text: string): string {
  return text
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
}
