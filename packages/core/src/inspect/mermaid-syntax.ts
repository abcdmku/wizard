/**
 * Mermaid text primitives: unique safe identifiers, quoted labels and durations.
 * @internal
 */

/** Allocate Mermaid-safe identifiers, including when paths sanitize to the same text. */
export function identifiers() {
  const taken = new Set<string>()
  return (path: readonly string[]): string => {
    // A prefix avoids Mermaid keywords and inherited keys in the renderer's layout tables.
    const base = 'n_' + path.join('__').replace(/\W/g, '_')
    let id = base
    for (let n = 2; taken.has(id); n++) id = `${base}_${n}`
    taken.add(id)
    return id
  }
}

/**
 * A quoted Mermaid label: line breaks become spaces (a raw CR / LF ends the statement), every
 * entity / syntax character becomes a Mermaid entity code, and `lines` are joined with `<br/>`.
 */
export function quote(...lines: readonly string[]): string {
  const safe = lines.map((line) =>
    line.replace(/\r\n|\r|\n/g, ' ').replace(/["&<>#;[\]|]/g, (c) => `#${c.charCodeAt(0)};`),
  )
  return `"${safe.join('<br/>')}"`
}

/** `900000` → `15m`; falls back to the largest whole unit, else `ms`. */
export function duration(ms: number): string {
  const units: ReadonlyArray<readonly [suffix: string, size: number]> = [
    ['d', 86_400_000],
    ['h', 3_600_000],
    ['m', 60_000],
    ['s', 1_000],
  ]
  for (const [suffix, size] of units)
    if (ms >= size && ms % size === 0) return `${ms / size}${suffix}`
  return `${ms}ms`
}
