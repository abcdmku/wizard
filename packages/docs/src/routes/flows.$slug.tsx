import { flows } from 'virtual:flows'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { FlowPage } from '../components/flows/flow-page'
import { site } from '../lib/site'

export const Route = createFileRoute('/flows/$slug')({
  loader: ({ params }) => {
    if (!flows.some((flow) => flow.slug === params.slug)) throw notFound()
  },
  head: ({ params }) => ({ meta: [{ title: `${params.slug} | ${site.name}` }] }),
  component: FlowRoute,
})

function FlowRoute() {
  const { slug } = Route.useParams()
  const flow = flows.find((entry) => entry.slug === slug)
  return flow ? <FlowPage key={slug} flow={flow} /> : null
}
