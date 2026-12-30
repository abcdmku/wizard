import { inspect } from '@openwizard/core/inspect'
import { Link } from '@tanstack/react-router'
import { type ComponentType, type KeyboardEvent, useId, useRef, useState } from 'react'
import { refund } from '../../../snippets/agents/refund'
import { Example } from '../map/demo'
import { type DemoName, demoFor } from '../map/demos'
import { FlowMap } from '../map/flow-map'
import ExpenseCode from './code/expense.mdx'
import LedgerCode from './code/ledger.mdx'
import PriceCode from './code/price.mdx'
import TripCode from './code/trip.mdx'

const features = [
  {
    title: 'Typed from step to step',
    text: 'A step that needs an earlier result receives it with its exact type. An unknown step id or a wrong payload is a compile error.',
    code: 'needs: { order, approval }',
    page: 'learn/needs',
  },
  {
    title: 'Safe to retry',
    text: 'Set a retry policy per step. Every attempt carries the same idempotency key, including one after a crash.',
    code: "retry: { retries: 3, backoff: 'exponential' }",
    page: 'learn/failures',
  },
  {
    title: 'Waits for people and systems',
    text: 'Pause for a form, a webhook or a deadline. Payloads are checked against a schema before your code sees them.',
    code: "timeout: { after: '48h', next: 'expired' }",
    page: 'learn/wait',
  },
  {
    title: 'Undoes finished work',
    text: 'When a later step fails for good, the run calls the undo function of each finished step, newest first.',
    code: "onFailure: 'compensate'",
    page: 'learn/failures',
  },
  {
    title: 'Saved as plain JSON',
    text: 'Keep the snapshot in your own database. Another process can load it and continue at the same step.',
    code: 'wizard.resume(await store.get(key))',
    page: 'learn/save-resume',
  },
  {
    title: 'Safe to show in a browser',
    text: 'A projection sends the client only the fields you list. Commands that come back are checked on the server.',
    code: 'defineProjection(wizard, { expose })',
    page: 'advanced/client',
  },
] as const

export function Features() {
  return (
    <section className="band">
      <div className="band-head">
        <h2>The parts you would otherwise write yourself</h2>
        <p>
          Retries, waits, recovery and state are options on a step. Your code stays ordinary
          functions that call your own services.
        </p>
      </div>
      <ul className="cells">
        {features.map(({ title, text, code, page }) => (
          <li key={title}>
            <Link to="/$" params={{ _splat: page }} preload="intent">
              <h3>{title}</h3>
              <p>{text}</p>
              <code>{code}</code>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

interface Failure {
  readonly demo: DemoName
  readonly label: string
  readonly text: string
  readonly Code: ComponentType<Record<string, unknown>>
}

const failures: readonly [Failure, ...Failure[]] = [
  {
    demo: 'trip',
    label: 'Undo',
    text: 'The payment is declined after three bookings. The run cancels the car, the hotel and the flight, in that order.',
    Code: TripCode,
  },
  {
    demo: 'ledger',
    label: 'Retry',
    text: 'The ledger is down for two calls. The step backs off, then posts with the same key on the third attempt.',
    Code: LedgerCode,
  },
  {
    demo: 'expense',
    label: 'Time out',
    text: 'The run waits 48 hours for a decision. Approve it, or skip ahead to see where it goes without one.',
    Code: ExpenseCode,
  },
  {
    demo: 'fallback',
    label: 'Fall back',
    text: 'The live price service fails, so the quote uses the list price instead.',
    Code: PriceCode,
  },
]

export function Failures() {
  const [active, setActive] = useState(0)
  const tabs = useRef<HTMLDivElement>(null)
  const id = useId()
  const failure = failures[active] ?? failures[0]
  const demo = demoFor(failure.demo)
  if (!demo) throw new Error(`Unknown demo ${failure.demo}`)
  const move = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const next = (active + step + failures.length) % failures.length
    setActive(next)
    tabs.current?.querySelectorAll('button')[next]?.focus()
  }
  return (
    <section className="band">
      <div className="band-head">
        <h2>Failure handling you can run</h2>
        <p>Four real wizards with a broken service. Run one and follow what happens.</p>
      </div>
      <div className="tabs" role="tablist" aria-label="Kinds of failure" ref={tabs}>
        {failures.map(({ label }, index) => (
          <button
            key={label}
            type="button"
            role="tab"
            id={`${id}-${index}`}
            aria-selected={index === active}
            aria-controls={`${id}-panel`}
            tabIndex={index === active ? 0 : -1}
            onKeyDown={move}
            onClick={() => setActive(index)}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        className="failure"
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-${active}`}
      >
        <p>{failure.text}</p>
        <Example key={failure.demo} demo={demo} hasLog>
          <failure.Code />
        </Example>
      </div>
    </section>
  )
}

const outputs = [
  ['Map', 'toSVG(inspect(refund))', 'A picture of the flow for a README or a pull request.'],
  ['Guide', 'toMarkdown(inspect(refund))', 'Inputs, events, retries and warnings on one page.'],
  ['Explanation', "run.explain('pay')", 'Why a step of a live run has not started.'],
  ['Trace', 'formatTrace(run.log())', 'One sentence per event, for a ticket or a test.'],
] as const

const reviewed = inspect(refund)

export function Review() {
  return (
    <section className="band review">
      <div className="band-head">
        <h2>Which refunds need approval?</h2>
        <p>
          In this example, a $99 refund goes through automatically. A $100 refund waits for a
          manager. OpenWizard draws both paths from the code so your team can review the policy
          before it goes live.
        </p>
        <Link to="/flows/$slug" params={{ slug: 'refund' }} className="button button-line">
          Explore the refund flow
        </Link>
      </div>
      <div className="review-body">
        <div className="frame">
          <div className="run-bar">
            <code>refund.ts</code>
          </div>
          <div className="run-map">
            <FlowMap graph={reviewed} row={76} />
          </div>
        </div>
        <dl>
          {outputs.map(([title, code, text]) => (
            <div key={title}>
              <dt>
                {title}
                <code>{code}</code>
              </dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

const packages = [
  ['core', 'Define wizards and run them, in Node.js or a browser.'],
  ['durable', 'Serve a run from several processes with leases.'],
  ['drizzle', 'Store runs in PostgreSQL or SQLite.'],
  ['react', 'Typed hooks over a run or its projection.'],
  ['http', 'A run API, signed webhooks and OpenAPI.'],
  ['effect', 'Run Effect programs as steps.'],
  ['opentelemetry', 'Record runs and steps as spans.'],
  ['devtools', 'A panel that shows where a run is and why.'],
] as const

export function Packages() {
  return (
    <section className="band">
      <div className="band-head">
        <h2>Add only what you need</h2>
        <p>Start with the core package. The others connect it to your stack.</p>
      </div>
      <ul className="cells cells-small">
        {packages.map(([name, text]) => (
          <li key={name}>
            <Link to="/$" params={{ _splat: `packages/${name}` }} preload="intent">
              <h3>
                <code>@openwizard/{name}</code>
              </h3>
              <p>{text}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
