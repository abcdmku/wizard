import { boundary, defineWizard } from '@openwizard/core'
import { z } from 'zod'

export interface Deps {
  notifier: { requestApproval(requestId: string, amount: number): Promise<{ ticket: string }> }
}

const Decision = z.object({ approved: z.boolean(), by: z.string() })

export const approval = defineWizard(
  {
    name: 'expense-approval',
    description: 'Requests approval for an expense. The 48-hour deadline survives a restart.',
    version: 1, // part of the persistence identity together with `name`
    context: z.object({ requestId: z.string(), amount: z.number().positive() }),
    events: { 'approval.decided': Decision },
    deps: boundary.trusted<Deps>(),
  },
  ({ step, steps }) => {
    // Resume fails interrupted non-idempotent work so the host can decide whether to retry.
    const notify = step({
      description: 'Sends the request ID and amount to the notification service.',
      run: ({ context, deps }) => deps.notifier.requestApproval(context.requestId, context.amount),
      next: 'awaitDecision',
    })
    // The absolute deadline survives a snapshot and resume.
    const awaitDecision = step({
      description: 'Waits for the decision and the name of the person who made it.',
      waitFor: { 'approval.decided': ({ payload }) => ({ done: payload }) },
      timeout: { after: '48h', next: 'expired' },
    })
    // A timed-out wait is skipped, so the steps that need the decision are skipped with it.
    const route = step({
      description: 'Accepts the expense when the approved flag is true and rejects it otherwise.',
      needs: { decision: awaitDecision },
      targets: ['approved', 'rejected'],
      next: ({ needs }) => (needs.decision.approved ? 'approved' : 'rejected'),
    })
    const approved = step({
      description: 'Returns the name of the person who approved the expense.',
      needs: { decision: awaitDecision },
      run: ({ needs }) => `approved by ${needs.decision.by}`,
    })
    const rejected = step({
      description: 'Returns the name of the person who rejected the expense.',
      needs: { decision: awaitDecision },
      run: ({ needs }) => `rejected by ${needs.decision.by}`,
    })
    const expired = step({
      description: 'Ends the run when nobody decided in time.',
      run: () => 'expired: nobody decided within 48h',
    })
    return steps({ notify, awaitDecision, route, approved, rejected, expired }, { start: 'notify' })
  },
)

// V2 adds currency. approvalV2.resume(saved, { migrate }) converts V1 snapshots before use.
export const approvalV2 = defineWizard(
  {
    name: 'expense-approval',
    description:
      'Requests approval for an expense in EUR or USD. The currency appears in the approval message.',
    version: 2,
    context: z.object({
      requestId: z.string(),
      amount: z.number().positive(),
      currency: z.enum(['EUR', 'USD']),
    }),
    events: { 'approval.decided': Decision },
    deps: boundary.trusted<Deps>(),
  },
  ({ step, steps }) => {
    const notify = step({
      description: 'Sends the request ID and amount to the notification service.',
      run: ({ context, deps }) => deps.notifier.requestApproval(context.requestId, context.amount),
      next: 'awaitDecision',
    })
    const awaitDecision = step({
      description: 'Waits for the decision and the name of the person who made it.',
      waitFor: { 'approval.decided': ({ payload }) => ({ done: payload }) },
      timeout: { after: '48h', next: 'expired' },
    })
    const route = step({
      description: 'Accepts the expense when the approved flag is true and rejects it otherwise.',
      needs: { decision: awaitDecision },
      targets: ['approved', 'rejected'],
      next: ({ needs }) => (needs.decision.approved ? 'approved' : 'rejected'),
    })
    const approved = step({
      description: 'Returns the approver’s name and the expense currency.',
      needs: { decision: awaitDecision },
      run: ({ context, needs }) => `approved by ${needs.decision.by} (${context.currency})`,
    })
    const rejected = step({
      description: 'Returns the name of the person who rejected the expense.',
      needs: { decision: awaitDecision },
      run: ({ needs }) => `rejected by ${needs.decision.by}`,
    })
    const expired = step({
      description: 'Ends the run when nobody decided in time.',
      run: () => 'expired: nobody decided within 48h',
    })
    return steps({ notify, awaitDecision, route, approved, rejected, expired }, { start: 'notify' })
  },
)
