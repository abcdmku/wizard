/**
 * Plan structural review cases from inspect() without importing a definition or calling hooks.
 * A case follows one target per dynamic decision, all static successors, and one event per
 * successful wait. Hook predicates and service responses still need runtime fixtures.
 */
export function planPaths(graph, { maxCases = 256 } = {}) {
  if (!Number.isSafeInteger(maxCases) || maxCases < 1) {
    throw new RangeError('maxCases must be a positive safe integer')
  }
  const { starts, declared } = indexGraph(graph)
  const notes = new Set()
  let plan = enumerate(starts, maxCases, notes, false)
  if (plan.exceeded) {
    // Re-plan rather than keeping the first N combinations. An early fan-out can otherwise
    // consume the budget before deeper decisions or even entire branches are exercised.
    notes.add(`More than ${maxCases} combinations. Sampling each reachable decision separately.`)
    plan = enumerate(starts, maxCases, notes, true)
    if (plan.exceeded) notes.add(`Some decisions exceed the ${maxCases}-case sample limit.`)
  }
  const limited = notes.size > 0
  if (graph.nodes.some((n) => n.dynamicNext || n.waitsFor || n.hooks.includes('when'))) {
    notes.add(
      'One target per decision and one event per successful wait. Hook logic can rule out combinations.',
    )
  }
  // Each declaration has its own object even if two decisions have the same display label.
  const missing = declared.filter((item) => !plan.covered.has(item)).map((item) => item.label)
  const coverage = { total: declared.length, covered: plan.covered.size, missing }
  return { cases: plan.cases, limited, notes: [...notes], coverage }
}

/** Display a step in its child scope, keeping literal slash IDs distinct. */
export function stepName(path, id) {
  return [...path, id].map((s) => s.replaceAll('\\', '\\\\').replaceAll('/', '\\/')).join(' / ')
}

function indexGraph(graph) {
  const scopes = new Map()
  const declared = []
  const decision = (item) => {
    declared.push(item)
    return item
  }
  const scope = (path) => {
    const key = JSON.stringify(path)
    if (!scopes.has(key)) scopes.set(key, { nodes: new Map(), starts: [] })
    return scopes.get(key)
  }
  for (const node of graph.nodes) {
    const { path, id } = node
    const name = stepName(path, id)
    const group = scope(path)
    group.nodes.set(id, {
      name,
      guard: node.hooks.includes('when') ? [true, false] : undefined,
      outcomes: node.waitsFor?.map((event) =>
        decision({ event, label: `${name} receives ${event}` }),
      ) ?? [{}],
      child: node.child ? scope([...path, id]).starts : undefined,
      dynamic: node.dynamicNext,
      needs: new Map(),
      sources: [],
      affected: new Set(),
      next: [],
      routes: [],
    })
  }
  for (const edge of graph.edges) {
    const group = scope(edge.path)
    const target = group.nodes.get(edge.to)
    if (edge.kind === 'start') {
      group.starts.push(target)
      continue
    }
    const source = group.nodes.get(edge.from)
    source.affected.add(target)
    if (edge.kind === 'needs') {
      const key = edge.alias ?? edge.from
      if (!target.needs.has(key)) target.needs.set(key, { mode: edge.mode, inputs: [] })
      target.needs.get(key).inputs.push(source)
      continue
    }
    target.sources.push(source)
    if (edge.kind === 'next') source.next.push(target)
    else if (edge.kind === 'route') {
      source.routes.push(decision({ target, label: `${source.name} → ${target.name}` }))
      target.routed = true
    } else
      source.outcomes.push(
        decision({
          alternate: edge.kind,
          target,
          label: `${source.name} ${edge.kind} → ${target.name}`,
        }),
      )
  }
  return { starts: scope([]).starts, declared }
}

/**
 * Each pending prefix fixes the decisions through its last fork. Extend only reached forks,
 * so a branch that skips a wait never multiplies by that wait's events. For large graphs,
 * fork once per decision site across the whole search to spread coverage across the graph.
 */
function enumerate(starts, limit, notes, sample) {
  const cases = []
  const covered = new Set()
  const expanded = new Set()
  const pending = [[]]
  let exceeded = false
  for (const prefix of pending) {
    const trail = []
    function choose(options) {
      if (options.length === 1) return options[0]
      const selected = prefix[trail.length]
      if (selected === undefined && (!sample || !expanded.has(options))) {
        expanded.add(options)
        for (let i = 1; i < options.length; i++) {
          if (pending.length >= limit) {
            exceeded = true
            break
          }
          pending.push([...trail, i])
        }
      }
      trail.push(selected ?? 0)
      return options[selected ?? 0]
    }
    const steps = []
    const choices = []
    const title = []
    walk(starts, { steps, choices, title, choose, notes, covered })
    cases.push({ title: title.join(' · ') || 'Main path', steps, choices })
    if (exceeded && !sample) break
  }
  return { cases, exceeded, covered }
}

/** A route target needs an explicit arrival. Other joins can start from their producers. */
function readiness(node, arrived, settled) {
  let waiting = false
  for (const { mode, inputs } of node.needs.values()) {
    const done = (source) => settled.get(source) === 'done'
    const skipped = (source) => settled.get(source) === 'skipped'
    if (mode === 'any') {
      if (inputs.every(skipped)) return 'skipped'
      if (!inputs.some(done)) waiting = true
    } else {
      if (mode !== 'optional' && inputs.some(skipped)) return 'skipped'
      if (!inputs.every((source) => settled.has(source))) waiting = true
    }
  }
  if (!arrived.has(node) && (!node.needs.size || node.routed)) {
    return node.sources.every((source) => settled.has(source)) ? 'skipped' : 'pending'
  }
  return waiting ? 'pending' : 'ready'
}

/** Process a work queue rather than recursing down a chain. Recurse only into a child scope. */
function walk(starts, trace) {
  const arrived = new Map(starts.map((node) => [node, null]))
  const settled = new Map()
  const paused = new Set()
  const queue = [...starts]
  for (const node of queue) {
    if (settled.has(node) || paused.has(node)) continue
    const state = readiness(node, arrived, settled)
    if (state === 'pending') continue
    if (state === 'skipped') settled.set(node, 'skipped')
    else {
      const result = follow(node, trace)
      if (!result) {
        paused.add(node)
        continue
      }
      const { skipped, targets } = result
      settled.set(node, skipped ? 'skipped' : 'done')
      for (const target of targets) {
        if (settled.has(target) && closesLoop(node, target, arrived, settled)) {
          trace.notes.add('Loops stop at the first return to a visited step.')
          trace.steps.push(target.name)
          paused.add(target)
        } else if (!arrived.has(target)) arrived.set(target, node)
      }
    }
    for (const target of node.affected) queue.push(target)
  }
  return !paused.size
}

/** Parallel branches can converge on an already visited node. Only a return to an ancestor loops. */
function closesLoop(node, target, arrived, settled) {
  const ancestors = new Set([node])
  for (const current of ancestors) {
    if (current === target) return true
    const from = arrived.get(current)
    if (from) ancestors.add(from)
    for (const { inputs } of current.needs.values()) {
      for (const input of inputs) if (settled.has(input)) ancestors.add(input)
    }
  }
  return false
}

function follow(node, trace) {
  const { choose, title, choices, steps } = trace
  const skipped = node.guard && !choose(node.guard)
  if (node.guard) {
    const label = `${skipped ? 'Skip' : 'Run'} ${node.name}`
    choices.push(label)
    title.push(label)
  }
  // A false guard skips the work and follows normal next. A timeout or fallback skips
  // the output and follows only the alternate edge. Consumers handle both via need modes.
  if (!skipped) {
    steps.push(node.name)
    const outcome = choose(node.outcomes)
    const { event, alternate, target } = outcome
    if (outcome.label) {
      trace.covered.add(outcome)
      choices.push(outcome.label)
    }
    if (alternate) {
      title.push(`${node.name} ${alternate}`)
      return { skipped: true, targets: [target] }
    }
    if (event) title.push(event)
    if (node.child && !walk(node.child, trace)) return
  }
  if (node.routes.length) {
    const route = choose(node.routes)
    const { target } = route
    trace.covered.add(route)
    choices.push(route.label)
    title.push(target.name)
    return { skipped, targets: [target] }
  }
  if (node.dynamic) {
    trace.notes.add(`${node.name} has no declared targets.`)
    return
  }
  return { skipped, targets: node.next }
}
