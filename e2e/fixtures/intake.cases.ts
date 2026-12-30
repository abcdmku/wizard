import type { DraftOf } from '@openwizard/core'
import { createTestScheduler } from '@openwizard/core/testing'
import { intakeFlow } from '../../systems/01-intake/api/workflow/flow'
import { INTAKE_EDIT_ORDER } from '../../systems/01-intake/api/workflow/invalidation'
import type {
  EligibilityPath,
  IntakeResult,
  IntakeViewStepId,
  LegalStructure,
  ReviewerDecision,
  RiskOutcome,
} from '../../systems/01-intake/shared'
import { check } from '../check'
import { matrix } from '../matrix'
import type { RuntimeCase } from '../types'

const timestamp = '2026-08-23T10:00:00.000Z'
const evidence = {
  standard: 'standardFinancials',
  hardship: 'hardshipEvidence',
  appeal: 'appeal',
} as const
const applicant = {
  applicationId: 'application-1',
  tenantId: 'tenant-1',
  applicantId: 'applicant-1',
  applicantName: 'Ada Jones',
  changeRequestCount: 0,
}

function intake(
  legalStructure: LegalStructure,
  path: EligibilityPath,
  source: IntakeResult['source'],
  decision: IntakeResult['decision'],
  edit?: IntakeViewStepId,
): RuntimeCase {
  const field = edit?.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`)
  const approved = decision === 'approved'
  return {
    wizard: intakeFlow,
    title: edit
      ? `Reopen ${field} and repeat the risk check`
      : `${legalStructure}, ${path}, ${source}, ${decision}`,
    example: {
      inputs: {
        Path: edit ? 'Reopened' : path,
        Business: legalStructure === 'incorporated' ? 'Company' : 'Sole trader',
        'Risk checks': edit ? '2' : '1',
      },
      note: edit
        ? 'Editing a form starts a fresh risk check. A late rejection from the old check must be ignored.'
        : {
            standard: 'Six months of trading and a 19% revenue drop require standard financials.',
            hardship: 'A 20% revenue drop moves this application to hardship review.',
            appeal: 'With only five months of trading, the applicant must provide an appeal.',
          }[path],
      when:
        field ??
        (source === 'automatic'
          ? `Risk check ${approved ? 'passes' : 'fails'}`
          : `Reviewer ${approved ? 'approves' : 'rejects'}`),
      outcome: edit ? 'Rechecked · approved' : approved ? 'Approved' : 'Rejected',
    },
    async run() {
      const jobs: string[] = []
      const run = intakeFlow.create(applicant, {
        scheduler: createTestScheduler(),
        deps: {
          prefill: async () => ({
            registryProfile: {
              legalStructure,
              legalName: 'Riverside Print',
              registrationNumber: 'REG-42',
              postalCode: '60601',
              verified: true,
            },
            fetchedAt: timestamp,
          }),
          enqueueRisk: async (_, input, key) => {
            check(input.eligibilityPath === path, 'Wrong evidence sent for risk scoring')
            check(input.documentCount === 1, 'Missing document metadata')
            jobs.push(key)
            return key
          },
        },
      })
      const forms = {
        consent: {
          consentToRegistry: true,
          consentToPreviousApplication: false,
          contactEmail: 'ada@example.test',
        },
        businessProfile: {
          annualRevenue: 80_000,
          requestedAmount: 12_000,
          employeeCount: 5,
          tradingMonths: path === 'appeal' ? 5 : 6,
          experiencedHardship: false,
          revenueDropPercent: path === 'hardship' ? 20 : 19,
        },
        beneficialOwners: {
          owners: [{ id: '1', name: applicant.applicantName, ownershipPercent: 100 }],
        },
        standardFinancials: {
          annualExpenses: 60_000,
          cashOnHand: 8_000,
          fiscalYearEnd: '2026-12-31',
        },
        hardshipEvidence: {
          impactSummary: 'A flood closed the shop for more than a month.',
          recoveryPlan: 'Move the presses and resume orders in October.',
          evidenceReference: 'claim-01',
        },
        appeal: {
          appealReason: 'The company was recently incorporated.',
          supportingFacts: 'Invoices show another year of prior trading.',
        },
        documents: {
          documents: [
            {
              id: '1',
              name: 'ledger.pdf',
              sizeBytes: 512,
              category: 'financial',
              uploadedAt: timestamp,
            },
          ],
        },
        review: { confirmed: true, signatureName: applicant.applicantName },
      } satisfies { [K in IntakeViewStepId]: DraftOf<typeof intakeFlow, K> }
      const submit = async (step: IntakeViewStepId) => {
        check(run.getState().current === step, `Expected form ${step}`)
        check((await run.setInput(step, forms[step])).ok, `Cannot fill ${step}`)
        check((await run.next()).ok, `Rejected form ${step}`)
        await run.awaitOutcome()
      }
      const risk = async (jobId: string, outcome: RiskOutcome) => {
        const result = await run.send('risk.completed', {
          jobId,
          outcome,
          score: 60,
          reasons: [],
          completedAt: timestamp,
        })
        check(result.ok, 'Risk event rejected')
        await run.awaitOutcome()
      }
      const review = async (action: ReviewerDecision, requestedFields: string[] = []) => {
        check(run.getState().steps.manualReview.status === 'active', 'No reviewer assigned')
        const result = await run.send('review.decided', {
          decision: action,
          requestedFields,
          reviewerId: 'reviewer-1',
          reason: 'Reviewed the attached evidence.',
          decidedAt: timestamp,
        })
        check(result.ok, 'Reviewer decision rejected')
        await run.awaitOutcome()
      }
      try {
        check((await run.start()).ok, 'Intake did not start')
        const route: IntakeViewStepId[] = ['consent', 'businessProfile']
        if (legalStructure === 'incorporated') route.push('beneficialOwners')
        route.push(evidence[path], 'documents', 'review')
        for (const step of route) await submit(step)
        const first = jobs[0]
        check(first && jobs.length === 1, 'Expected one risk job')
        let job = first
        if (edit) {
          await risk(first, 'manual-review')
          await review('request-changes', [edit])
          const index = route.indexOf(edit)
          check(index >= 0, `No ${edit} on this application`)
          for (const step of route.slice(index)) await submit(step)
          check(jobs[1] && jobs[1] !== first && !jobs[2], 'Expected one fresh risk job')
          job = jobs[1]
          await risk(first, 'rejected')
          check(run.getState().steps.awaitRisk.status === 'active', 'Accepted a stale risk job')
        }
        await risk(job, source === 'reviewer' ? 'manual-review' : decision)
        if (source === 'reviewer') await review(decision === 'approved' ? 'approve' : 'reject')
        const result = await run.awaitOutcome()
        check(result.status === 'done', 'Intake did not finish')
        check(
          result.output.decision === decision && result.output.source === source,
          'Wrong decision',
        )
        return `${result.output.decision} (${result.output.source}) after ${edit ? 'two risk checks' : 'one risk check'}`
      } finally {
        run.dispose()
      }
    },
  }
}

const cases = matrix({
  legalStructure: ['sole-proprietor', 'incorporated'],
  path: ['standard', 'hardship', 'appeal'],
  source: ['automatic', 'reviewer'],
  decision: ['approved', 'rejected'],
}).map(({ legalStructure, path, source, decision }) =>
  intake(legalStructure, path, source, decision),
)

for (const edit of INTAKE_EDIT_ORDER) {
  const path = edit === 'appeal' ? 'appeal' : edit === 'hardshipEvidence' ? 'hardship' : 'standard'
  cases.push(intake('incorporated', path, 'automatic', 'approved', edit))
}

export default cases
