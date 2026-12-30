import type { RunEvent } from '@openwizard/core'
import { traceLine } from '@openwizard/core/inspect'
import type { ReactElement } from 'react'
import { eventSentence } from '../words/event'

/** The sentence of an event. A step id keeps its own spelling, so it can be found in the code. */
export function EventSentence({ event }: { readonly event: RunEvent }): ReactElement {
  const sentence = eventSentence(event)
  const { step } = traceLine(event)
  if (step === '' || !sentence.startsWith(`${step} `))
    return <>{sentence.charAt(0).toUpperCase() + sentence.slice(1)}</>
  return (
    <>
      <strong>{step}</strong>
      {sentence.slice(step.length)}
    </>
  )
}
