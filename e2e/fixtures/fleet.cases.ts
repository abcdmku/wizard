import { createTestScheduler } from '@openwizard/core/testing'
import { Effect, Layer, ManagedRuntime } from 'effect'
import * as TestClock from 'effect/testing/TestClock'
import { makeDeliveryEffectsLayer } from '../../systems/02-fleet/apps/fleet-api/src/delivery-effects'
import {
  deliveryFlow,
  makeDeliveryFlow,
} from '../../systems/02-fleet/apps/fleet-api/src/delivery-flow'
import type { AutomatedAction } from '../../systems/02-fleet/apps/fleet-api/src/delivery-model'
import { check } from '../check'
import type { RuntimeCase } from '../types'

const approval = ['approve', 'decline', 'approval expires'] as const
const dispatch = ['resolve', 'reroute', 'complete', 'cancel', 'rescore'] as const
const scenarios = {
  'pickup expires': approval,
  'transit expires': approval,
  'normal transit': ['arrive', 'cancel'],
  P3: ['arrive', 'reroute expires'],
  P2: dispatch,
  P1: dispatch,
  P0: approval,
} as const
type Trigger = keyof typeof scenarios
type Decision = (typeof scenarios)[Trigger][number]

// A fresh low fault is P3. After 15s, medium and high faults gain three points.
const faults = {
  P3: { severity: 'low', capturedAt: 0, actions: ['reroute'] },
  P2: { severity: 'medium', capturedAt: 0, actions: ['queue'] },
  P1: { severity: 'medium', capturedAt: -15_000, actions: ['stop_assignments', 'page_dispatcher'] },
  P0: {
    severity: 'high',
    capturedAt: -15_000,
    actions: ['emergency_stop', 'page_dispatcher', 'page_manager'],
  },
} as const

async function deliver(trigger: Trigger, decision: Decision) {
  const actions: AutomatedAction[] = []
  const effects = makeDeliveryEffectsLayer(({ action }) => {
    actions.push(action)
    return Effect.succeed({ action, recordedAtMs: 0 })
  })
  const runtime = ManagedRuntime.make(Layer.merge(effects, TestClock.layer()))
  const scheduler = createTestScheduler()
  const run = makeDeliveryFlow(runtime).create(
    {
      tenantId: 'fleet',
      deliveryId: 'order-1',
      procedureState: 'assignment',
      anomalyResolved: false,
    },
    { scheduler },
  )
  const command = { commandId: 'dispatch-1', at: 0 }
  try {
    check((await run.start()).ok, 'Could not assign the delivery')
    await run.awaitOutcome()
    check(actions[0] === 'start_assignment', 'Assignment was not recorded')
    check(run.getState().steps.pickup.status === 'active', 'Expected the pickup wait')
    if (trigger === 'pickup expires') scheduler.advance(30 * 60_000)
    else {
      check((await run.send('pickupConfirmed', { at: 0 })).ok, 'Pickup rejected')
      check(run.getState().steps.transit.status === 'active', 'Expected the transit wait')
      if (trigger === 'transit expires') scheduler.advance(120 * 60_000)
      else if (trigger !== 'normal transit') {
        const { severity, capturedAt, actions: expected } = faults[trigger]
        const sent = await run.send('telemetry', {
          commandId: 'sensor-1',
          capturedAt,
          batteryPercent: 95,
          tempC: 6,
          traffic: 'clear',
          position: { x: 0, y: 0, heading: 0 },
          fault: { code: 'temperature', detail: 'Cold chain alert', severity },
        })
        check(sent.ok, 'Telemetry rejected')
        await run.awaitOutcome()
        check(run.getState().context.band === trigger, `Expected priority ${trigger}`)
        check(actions.slice(1).join() === expected.join(), `Incorrect response to ${trigger}`)
      }
    }

    if (decision === 'approve' || decision === 'decline' || decision === 'approval expires') {
      check(run.getState().steps.operatorApproval.status === 'active', 'No operator approval wait')
      if (decision === 'approval expires') scheduler.advance(15 * 60_000)
      else {
        const reply = await run.send('approval', {
          ...command,
          actorRole: 'manager',
          approved: decision === 'approve',
        })
        check(reply.ok, 'Operator decision rejected')
      }
    } else if (decision === 'resolve' || decision === 'rescore') {
      check(run.getState().steps.dispatcherIntervention.status === 'active', 'No dispatcher wait')
      if (decision === 'rescore') {
        const count = actions.length
        scheduler.advance(5000)
        await run.awaitOutcome()
        check(run.getState().steps.rescore.status === 'done', 'Expected a new score after 5s')
        check(actions.length === count, 'Repeated actions without a priority change')
      }
      check((await run.send('anomalyResolved', command)).ok, 'Resolution rejected')
    } else if (decision === 'reroute expires') scheduler.advance(120 * 60_000)
    else if (decision !== 'arrive') {
      const reply = await run.send('intervention', {
        ...command,
        actorRole: 'dispatcher',
        action: decision,
      })
      check(reply.ok, 'Dispatcher action rejected')
    }

    const cancelled =
      decision === 'cancel' || decision === 'decline' || decision.endsWith('expires')
    if (!cancelled && decision !== 'complete') {
      if (trigger !== 'normal transit') {
        check(
          run.getState().steps.postInterventionTransit.status === 'active',
          'Delivery did not resume',
        )
      }
      check((await run.send('arrived', { at: scheduler.now() })).ok, 'Arrival rejected')
    }
    const result = await run.awaitOutcome()
    const expected = cancelled ? 'cancellation' : 'completion'
    if (decision === 'cancel') check(result.status === 'cancelled', 'Operator cancellation ignored')
    else check(result.status === 'done' && result.output.state === expected, `Expected ${expected}`)
    check(
      actions.filter((action) => action === 'mark_complete').length === (cancelled ? 0 : 1),
      'Unexpected completion count',
    )
    return `Delivery reached ${run.getState().context.procedureState} after ${actions.join(', ')}`
  } finally {
    run.dispose()
    await runtime.dispose()
  }
}

const responses = {
  'normal transit': [
    'Transit',
    'On time',
    'Track',
    'Arrival completes the delivery. Dispatch can also cancel it.',
  ],
  'pickup expires': [
    'Pickup',
    '30 min',
    'Review',
    'A missed pickup needs manager approval within 15 minutes.',
  ],
  'transit expires': [
    'Transit',
    '120 min',
    'Review',
    'A missed arrival needs manager approval within 15 minutes.',
  ],
  P3: [
    'P3',
    'Low',
    'Reroute',
    'A fresh low severity fault triggers a reroute. The new transit window lasts two hours.',
  ],
  P2: ['P2', 'Medium', 'Queue', 'A fresh medium severity fault enters the dispatch queue.'],
  P1: [
    'P1',
    'Medium',
    'Page',
    'After 15 seconds, this fault stops assignments and alerts dispatch.',
  ],
  P0: [
    'P0',
    'High',
    'Stop',
    'An emergency stop alerts dispatch and a manager. The manager has 15 minutes to respond.',
  ],
} as const
const decisions: Record<Decision, [string, string]> = {
  approve: ['Approve', 'Resume and deliver'],
  decline: ['Decline', 'Cancel delivery'],
  'approval expires': ['No reply', 'Cancel after 15 min'],
  arrive: ['Arrival', 'Mark complete'],
  'reroute expires': ['Route expires', 'Cancel delivery'],
  resolve: ['Resolve', 'Resume and deliver'],
  reroute: ['Reroute', 'Deliver on new route'],
  complete: ['Complete', 'Mark complete'],
  cancel: ['Cancel', 'Stop delivery'],
  rescore: ['Rescore', 'No duplicate actions'],
}

export default (Object.keys(scenarios) as Trigger[]).flatMap((trigger) =>
  scenarios[trigger].map((decision) => ({
    wizard: deliveryFlow,
    title: `${trigger}, ${decision}`,
    example: {
      inputs: {
        Trigger: responses[trigger][0],
        Condition: responses[trigger][1],
        Action: responses[trigger][2],
      },
      note: responses[trigger][3],
      when: decisions[decision][0],
      outcome: decisions[decision][1],
    },
    run: () => deliver(trigger, decision),
  })),
) satisfies RuntimeCase[]
