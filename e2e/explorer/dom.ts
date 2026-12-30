/** Small helpers in place of a framework. */

type Child = Node | string | false | undefined
type Attributes = Record<
  string,
  | string
  | number
  | boolean
  | undefined
  | ((event: Event) => void)
  | ((event: KeyboardEvent) => void)
>

function fill<T extends Element>(node: T, attributes: Attributes, children: readonly Child[]): T {
  for (const [name, value] of Object.entries(attributes)) {
    if (typeof value === 'function') node.addEventListener(name, value as EventListener)
    else if (value !== undefined && value !== false)
      node.setAttribute(name, value === true ? '' : String(value))
  }
  for (const child of children) if (child !== undefined && child !== false) node.append(child)
  return node
}

/** `h('button', { type: 'button', click: run }, 'Run')` */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Attributes = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  return fill(document.createElement(tag), attributes, children)
}

export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Attributes = {},
  ...children: Child[]
): SVGElementTagNameMap[K] {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  return fill(node, attributes, children)
}

/** Writing the same text again would still cost a layout. */
export function setText(node: Element, text: string) {
  if (node.textContent !== text) node.textContent = text
}

/** For text that is cut to one line. The tooltip has all of it. */
export function setLine(node: HTMLElement, text: string) {
  setText(node, text)
  if (node.title !== text) node.title = text
}

/** Set an attribute, or remove it when there is no value. */
export function mark(node: Element, name: string, value: string | boolean | undefined) {
  if (value === undefined || value === false) node.removeAttribute(name)
  else {
    const text = value === true ? '' : value
    if (node.getAttribute(name) !== text) node.setAttribute(name, text)
  }
}

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function duration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`
}

export const percent = (part: number, whole: number) =>
  // Round down, so 100% always means everything.
  whole ? Math.floor((part / whole) * 100) : 100

export const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Whether a key press belongs to the field it was typed in. */
export function isTyping(event: Event): boolean {
  const { target } = event
  return (
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement && target.type !== 'range')
  )
}
