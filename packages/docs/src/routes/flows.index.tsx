import { createFileRoute } from '@tanstack/react-router'
import { FlowIndex } from '../components/flows/flow-index'
import { site } from '../lib/site'

export const Route = createFileRoute('/flows/')({
  head: () => ({ meta: [{ title: `Flows | ${site.name}` }] }),
  component: FlowIndex,
})
