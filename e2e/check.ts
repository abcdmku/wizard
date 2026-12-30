/** Throw inside the browser so both the interactive runner and Playwright see the failure. */
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}
