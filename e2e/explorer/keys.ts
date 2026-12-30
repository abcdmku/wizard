/** Names that the build script, the recorder and the page agree on. */

export type StopKind =
  | 'lit'
  | 'running'
  | 'waiting'
  | 'retrying'
  | 'done'
  | 'failed'
  | 'skipped'
  | 'undone'

/** Child wizards can reuse a step id, so a stop is named by its whole path. */
export const stopKey = (path: readonly string[], id: string) => JSON.stringify([...path, id])

export const trackKey = (from: string, to: string) => `${from} ${to}`
