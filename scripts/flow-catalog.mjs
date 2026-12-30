// Prints every flow in the repository as JSON. The docs site builds its gallery from this.
import { loadFlows } from './lib/load-flows.mjs'

const flows = await loadFlows()
process.stdout.write(
  JSON.stringify(
    flows.map(({ slug, source, name, graph, fixtures, plan }) => ({
      slug,
      source,
      name,
      graph,
      cases: fixtures.map(({ title }) => title),
      routes: plan.cases.length,
    })),
  ),
)
