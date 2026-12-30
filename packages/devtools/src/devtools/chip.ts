/** The status of a run as one word. */
const WORDS: Readonly<Record<string, string>> = {
  idle: 'Ready',
  running: 'Running',
  waiting: 'Waiting',
  halted: 'Halted',
  failed: 'Failed',
  done: 'Completed',
  compensating: 'Undoing',
  cancelled: 'Cancelled',
}

export const statusWord = (status: string | undefined): string =>
  (status !== undefined && WORDS[status]) || 'No state'
