/** Cross finite input sets, preserving literals so case factories stay type checked. */
export function matrix<const T extends Record<string, readonly unknown[]>>(axes: T) {
  let rows: Record<string, unknown>[] = [{}]
  for (const [key, values] of Object.entries(axes)) {
    if (!values.length) throw new Error(`Empty test dimension: ${key}`)
    rows = rows.flatMap((row) => values.map((value) => ({ ...row, [key]: value })))
  }
  return rows as { [K in keyof T]: T[K][number] }[]
}
