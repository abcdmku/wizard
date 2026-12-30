/** Read the source maps TypeScript writes, to lead an error in the running code back to its line. */

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/** The numbers of one segment. Each digit holds five bits, and the first bit of a number its sign. */
function decode(segment: string): number[] {
  const numbers: number[] = []
  let value = 0
  let shift = 0
  for (const character of segment) {
    const digit = DIGITS.indexOf(character)
    value += (digit & 31) << shift
    if (digit & 32) {
      shift += 5
      continue
    }
    numbers.push(value & 1 ? -(value >> 1) : value >> 1)
    value = 0
    shift = 0
  }
  return numbers
}

/** The line in the TypeScript file, counted from 1, for a position in the emitted JavaScript. */
export function sourceLine(map: string, line: number, column: number): number | undefined {
  if (map === '') return undefined
  const { mappings } = JSON.parse(map) as { readonly mappings: string }
  let source = 0
  let found: number | undefined
  for (const [index, segments] of mappings.split(';').entries()) {
    if (index >= line) break
    let emitted = 0
    for (const segment of segments.split(',')) {
      const [columns = 0, , lines] = decode(segment)
      emitted += columns
      if (lines === undefined) continue
      source += lines
      if (index === line - 1 && (found === undefined || emitted < column)) found = source + 1
    }
  }
  return found
}
