/** Treat names, descriptions and compiler messages as single-line text. */
export function prose(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').replace(/[\\`*_<>[\]~]/g, '\\$&')
}

/** Code spans need a fence longer than any run of backticks in the value. */
export function code(text: string): string {
  text = text.replace(/[\r\n]+/g, ' ')
  if (!text.includes('`')) return `\`${text}\``
  const fence = '`'.repeat(text.split('`').length)
  return `${fence} ${text} ${fence}`
}

/** Omit the last column when it is empty for every row, as with optional descriptions. */
export function table(head: readonly string[], rows: readonly (readonly string[])[]): string[] {
  const columns = head.length - (rows.some((row) => row.at(-1)) ? 0 : 1)
  return [head, head.map(() => '---'), ...rows].map(
    (cells) =>
      `| ${cells
        .slice(0, columns)
        .map((cell) => cell.replaceAll('|', '\\|'))
        .join(' | ')} |`,
  )
}
