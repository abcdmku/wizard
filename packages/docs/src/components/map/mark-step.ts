import type { Manifest } from '@openwizard/core/inspect'
import { findStepSources } from './step-source'

/** Mark the lines of each listed step in the code of a frame. Lines of other steps are cleared. */
export function markSteps(
  frame: Element | null | undefined,
  graph: Manifest,
  marks: ReadonlyMap<string, string>,
): void {
  const code = frame?.querySelector('pre > code')
  if (!code) return
  const lines = [...code.querySelectorAll<HTMLElement>('[data-line]')]
  for (const line of lines) line.removeAttribute('data-marked')
  if (!marks.size) return
  const content = lines.map((line) => line.textContent ?? '').join('\n')
  for (const { key, firstLine, lastLine } of findStepSources([{ name: '', content }], graph)) {
    const mark = marks.get(key)
    if (mark === undefined) continue
    for (const line of lines.slice(firstLine - 1, lastLine)) line.dataset.marked = mark
  }
}
