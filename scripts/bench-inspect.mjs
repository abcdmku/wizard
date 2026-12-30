// Run after pnpm build. Separate cold assembly from rendering an already inspected manifest.
import { boundary, defineWizard } from '../packages/core/dist/index.js'
import { inspect, toFlowMap, toMarkdown, toMermaid, toSVG } from '../packages/core/dist/inspect.js'

function pipeline(size) {
  return defineWizard({ name: 'pipeline', context: boundary.trusted() }, ({ step, steps }) => {
    const map = { first: step({ run: () => 0 }) }
    let previous = map.first
    for (let i = 1; i < size; i++) {
      previous = step({ needs: { previous }, run: ({ needs }) => needs.previous + 1 })
      map[`task${i}`] = previous
    }
    return steps(map)
  })
}

function medianMs(work) {
  work()
  const samples = Array.from({ length: 7 }, () => {
    const start = performance.now()
    work()
    return performance.now() - start
  })
  samples.sort((a, b) => a - b)
  return Number(samples[3].toFixed(2))
}

console.log(`Node ${process.version}, median milliseconds over 7 samples after one warmup`)
console.table(
  [100, 500, 1000].map((steps) => {
    const wizard = pipeline(steps)
    const graph = inspect(wizard)
    return {
      steps,
      defineWizard: medianMs(() => pipeline(steps)),
      inspect: medianMs(() => inspect(wizard)),
      toMermaid: medianMs(() => toMermaid(graph)),
      toMarkdown: medianMs(() => toMarkdown(graph)),
      toFlowMap: medianMs(() => toFlowMap(graph)),
      toSVG: medianMs(() => toSVG(graph)),
    }
  }),
)
