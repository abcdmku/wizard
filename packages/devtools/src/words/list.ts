/** Short facts as one phrase: `Retries once, may skip`. */
export const phraseOf = (notes: readonly string[]): string =>
  notes.map((note, i) => (i ? note.charAt(0).toLowerCase() + note.slice(1) : note)).join(', ')

/** `a`, `a and b`, `a, b and c`. */
export function listOf(items: readonly string[], word: 'and' | 'or' = 'and'): string {
  const last = items.at(-1)
  if (last === undefined) return ''
  return items.length === 1 ? last : `${items.slice(0, -1).join(', ')} ${word} ${last}`
}
