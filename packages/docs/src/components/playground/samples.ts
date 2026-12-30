/** The playground runs the tested example sources as they are, and draws their maps from the same modules. */

import type { AnyWizardDefinition } from '@openwizard/core'
import { hello } from '../../../../../examples/01-happy-path/src/hello'
import helloSource from '../../../../../examples/01-happy-path/src/hello.ts?raw'
import helloMain from '../../../../../examples/01-happy-path/src/main.ts?raw'
import invoiceMain from '../../../../../examples/02-recoverable-failure/src/main.ts?raw'
import { syncInvoice } from '../../../../../examples/02-recoverable-failure/src/sync-invoice'
import invoiceSource from '../../../../../examples/02-recoverable-failure/src/sync-invoice.ts?raw'
import { bookTrip } from '../../../../../examples/03-non-recoverable-compensation/src/book-trip'
import tripSource from '../../../../../examples/03-non-recoverable-compensation/src/book-trip.ts?raw'
import tripMain from '../../../../../examples/03-non-recoverable-compensation/src/main.ts?raw'
import { approval } from '../../../../../examples/04-resume-from-snapshot/src/approval'
import approvalSource from '../../../../../examples/04-resume-from-snapshot/src/approval.ts?raw'
import approvalMain from '../../../../../examples/04-resume-from-snapshot/src/main.ts?raw'
import { checkout as payment } from '../../../../../examples/05-external-events/src/checkout'
import paymentSource from '../../../../../examples/05-external-events/src/checkout.ts?raw'
import paymentMain from '../../../../../examples/05-external-events/src/main.ts?raw'
import nestedMain from '../../../../../examples/06-nested-wizard/src/main.ts?raw'
import { order } from '../../../../../examples/06-nested-wizard/src/order'
import nestedSource from '../../../../../examples/06-nested-wizard/src/order.ts?raw'
import pipelineMain from '../../../../../examples/07-dag-pipeline/src/main.ts?raw'
import { pipeline } from '../../../../../examples/07-dag-pipeline/src/pipeline'
import pipelineSource from '../../../../../examples/07-dag-pipeline/src/pipeline.ts?raw'
import { checkout } from '../../../../../examples/09-mermaid/src/checkout'
import checkoutSource from '../../../../../examples/09-mermaid/src/checkout.ts?raw'
import checkoutMain from '../../../../../examples/09-mermaid/src/main.ts?raw'
import deliveryMain from '../../../../../examples/11-order-workflow/src/main.ts?raw'
import { orderWorkflow } from '../../../../../examples/11-order-workflow/src/order-workflow'
import deliverySource from '../../../../../examples/11-order-workflow/src/order-workflow.ts?raw'

export interface PlaygroundFile {
  readonly name: string
  readonly content: string
}

export interface PlaygroundSample {
  /** The value of `?example=` in links from the docs. */
  readonly id: string
  readonly title: string
  readonly about: string
  /** Draws the map before the editor has compiled anything. */
  readonly wizard: AnyWizardDefinition
  /** The definition, then the `main.ts` that drives it. */
  readonly files: readonly [PlaygroundFile, PlaygroundFile]
}

export const ENTRY = 'main.ts'

function sample(
  about: Omit<PlaygroundSample, 'files'>,
  name: string,
  source: string,
  main: string,
): PlaygroundSample {
  // Two example files start with a byte order mark, which the editor would show as a character.
  const content = source.replace(/^\uFEFF/, '')
  return {
    ...about,
    files: [
      { name, content },
      { name: ENTRY, content: main },
    ],
  }
}

/** 08 and 10 are React apps, and 12 and 13 deploy servers, so they do not run here. */
export const samples: readonly [PlaygroundSample, ...PlaygroundSample[]] = [
  sample(
    {
      id: '11-order-workflow',
      title: 'Wait a day for the carrier',
      about: 'An order reserves stock, charges the card and waits for the parcel to leave.',
      wizard: orderWorkflow,
    },
    'order-workflow.ts',
    deliverySource,
    deliveryMain,
  ),
  sample(
    {
      id: '03-non-recoverable-compensation',
      title: 'Undo a half-booked trip',
      about: 'The card is declined, so the car, the hotel and the flight are cancelled.',
      wizard: bookTrip,
    },
    'book-trip.ts',
    tripSource,
    tripMain,
  ),
  sample(
    {
      id: '07-dag-pipeline',
      title: 'Do two jobs at once',
      about: 'Two steps share one input and run side by side. A third waits for both.',
      wizard: pipeline,
    },
    'pipeline.ts',
    pipelineSource,
    pipelineMain,
  ),
  sample(
    {
      id: '04-resume-from-snapshot',
      title: 'Survive a crash',
      about: 'The process dies in the middle of an approval. Another one picks it up.',
      wizard: approval,
    },
    'approval.ts',
    approvalSource,
    approvalMain,
  ),
  sample(
    {
      id: '05-external-events',
      title: 'Catch an early payment',
      about: 'The webhook arrives before anyone is waiting for it, and nothing is lost.',
      wizard: payment,
    },
    'checkout.ts',
    paymentSource,
    paymentMain,
  ),
  sample(
    {
      id: '02-recoverable-failure',
      title: 'Try again until it works',
      about: 'The ledger is down for two calls. The third one posts the invoice.',
      wizard: syncInvoice,
    },
    'sync-invoice.ts',
    invoiceSource,
    invoiceMain,
  ),
  sample(
    {
      id: '06-nested-wizard',
      title: 'Put a wizard in a wizard',
      about: 'An order hands shipping to a second wizard and gets a tracking number back.',
      wizard: order,
    },
    'order.ts',
    nestedSource,
    nestedMain,
  ),
  sample(
    {
      id: '09-mermaid',
      title: 'Draw a map, run nothing',
      about: 'The definition is enough to draw the flow. No service is called.',
      wizard: checkout,
    },
    'checkout.ts',
    checkoutSource,
    checkoutMain,
  ),
  sample(
    {
      id: '01-happy-path',
      title: 'Say hello',
      about: 'One step, one result. Start here if you want to write your own.',
      wizard: hello,
    },
    'hello.ts',
    helloSource,
    helloMain,
  ),
]
