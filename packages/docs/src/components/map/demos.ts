/** The wizard behind each page's live map. The pages show the same files these imports run. */
import { hello } from '../../../../../examples/01-happy-path/src/hello'
import { syncInvoice } from '../../../../../examples/02-recoverable-failure/src/sync-invoice'
import { bookTrip } from '../../../../../examples/03-non-recoverable-compensation/src/book-trip'
import { approval as expense } from '../../../../../examples/04-resume-from-snapshot/src/approval'
import { orderWorkflow } from '../../../../../examples/11-order-workflow/src/order-workflow'
import { refund } from '../../../snippets/agents/refund'
import { delivery } from '../../../snippets/learn/branch'
import { checkout } from '../../../snippets/learn/children'
import { trip } from '../../../snippets/learn/compensate'
import { price } from '../../../snippets/learn/fallback'
import { signup } from '../../../snippets/learn/form'
import { dashboard } from '../../../snippets/learn/needs'
import { upload } from '../../../snippets/learn/retry'
import { report } from '../../../snippets/learn/steps'
import { approval } from '../../../snippets/learn/wait'
import type { FlowDemo } from './flow-demo'

/** Answer late enough for the reader to see the step at work, or to kill it. */
const later = <T>(value: T, ms = 900): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms))

const refuse = (message: string, ms = 900): Promise<never> =>
  later(null, ms).then(() => Promise.reject(new Error(message)))

const signupDemo: FlowDemo = {
  wizard: signup,
  context: {},
  forms: { contact: { email: 'ada@example.com' } },
}
const approvalDemo: FlowDemo = {
  wizard: approval,
  context: {},
  events: { approved: { by: 'Grace' } },
}

const demos = {
  'getting-started': { wizard: hello, context: { name: 'Ada' } },
  learn: {
    wizard: report,
    context: { reportId: 'r-1' },
    deps: () => ({ reports: { download: () => later({ pages: 12 }, 1600) } }),
  },
  'learn/needs': { wizard: dashboard, context: { userId: '7' } },
  'learn/forms': signupDemo,
  'learn/branch': { wizard: delivery, context: { speed: 'express' } },
  'learn/wait': approvalDemo,
  'learn/failures': {
    wizard: upload,
    context: { fileId: 'cat.png' },
    deps: () => {
      let calls = 0
      const save = () => (++calls < 3 ? refuse('Storage is busy') : later({ url: '/cat.png' }))
      return { storage: { save } }
    },
  },
  'learn/save-resume': signupDemo,
  'learn/children': {
    wizard: checkout,
    context: { country: 'NL' },
    forms: { street: { street: 'Keizersgracht 1' } },
  },
  'learn/inspect': approvalDemo,
  fallback: {
    wizard: price,
    context: { sku: 'chair', listPrice: 40 },
    deps: () => ({ live: { price: () => refuse('Price service is down') } }),
  },
  undo: {
    wizard: trip,
    context: { tripId: 'T1' },
    deps: () => ({
      flights: { book: () => later({ ref: 'F-1' }), cancel: () => later(undefined) },
      hotels: { book: () => refuse('No rooms left') },
    }),
  },
  ledger: {
    wizard: syncInvoice,
    context: { invoiceId: 'INV-7', amount: 120 },
    deps: () => {
      let calls = 0
      const post = () => (++calls < 3 ? refuse('Ledger unavailable') : later({ ref: 'L-7' }))
      return { ledger: { post } }
    },
  },
  trip: {
    wizard: bookTrip,
    context: { tripId: 'T1', total: 900 },
    deps: () => ({
      flights: { reserve: () => later({ pnr: 'F-1' }, 600), cancel: () => later(undefined, 400) },
      hotels: {
        reserve: () => later({ booking: 'H-1' }, 450),
        cancel: () => later(undefined, 400),
      },
      cars: { reserve: () => later({ rental: 'C-1' }, 700), cancel: () => later(undefined, 400) },
      payments: { charge: () => refuse('Card declined', 800) },
    }),
  },
  expense: {
    wizard: expense,
    context: { requestId: 'E-9', amount: 240 },
    deps: () => ({ notifier: { requestApproval: () => later(undefined) } }),
    events: { 'approval.decided': { approved: true, by: 'Grace' } },
    eventLabels: { 'approval.decided': 'Approve' },
  },
  refund: {
    wizard: refund,
    context: { orderId: 'o-2' },
    deps: () => ({
      orders: { find: () => later({ total: 1200 }) },
      payments: { refund: () => later({ refundId: 're_1' }) },
    }),
    forms: { request: { amount: 900, reason: 'never arrived' } },
    events: { 'refund.approved': { by: 'Grace' } },
  },
  invoice: {
    wizard: syncInvoice,
    context: { invoiceId: 'INV-7', amount: 120 },
    deps: () => ({ ledger: { post: () => later({ ref: 'L-7' }, 5000) } }),
  },
  order: {
    wizard: orderWorkflow,
    context: { orderId: 'o-42', lines: [{ sku: 'book-1', quantity: 2 }], total: 42 },
    deps: () => ({
      inventory: {
        reserve: () => later({ reservationId: 'R-1' }),
        release: () => later(undefined),
      },
      payments: { charge: () => later({ paymentId: 'P-1' }), refund: () => later(undefined) },
      fulfilment: { request: () => later({ requestId: 'S-1' }) },
    }),
    events: {
      'shipment.ready': {
        orderId: 'o-42',
        shipmentId: 'ship-42',
        trackingUrl: 'https://carrier.example/track/ship-42',
      },
    },
  },
} satisfies Record<string, FlowDemo>

export type DemoName = keyof typeof demos

export function demoFor(name: string): FlowDemo | undefined {
  return (demos as Readonly<Record<string, FlowDemo>>)[name]
}

export const demoNames = Object.keys(demos)
