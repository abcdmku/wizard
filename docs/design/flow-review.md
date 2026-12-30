# Flow review audit

The [flow index](../flows/README.md) pairs the runnable definitions with their maps. For a first review, compare the [checkout source](../../examples/09-mermaid/src/checkout.ts) with the [checkout page](../flows/09-checkout.md). Follow the payment timeout to see why the route takes an optional input.

## What the audit found

| Area | Finding | Change |
| --- | --- | --- |
| Authoring and CI | The repository had diagram printers, but a reviewer had to run them or read a hand-written test expectation. | The [generator](../../scripts/flow-docs.mjs) imports the definitions, writes changed pages and checks the full text in CI. The guide includes a [Vitest example](../../packages/docs/snippets/learn/review.test.ts) for other repositories. |
| Compiler | Valid long dependency chains could exhaust the call stack. Repeated aliases and wide fan-out caused repeated searches. | An explicit stack preserves traversal order. Starts and cycle reports use sets. The compiler records a consumer once per producer. |
| Inspection | A retry cap, recovery key or wizard policy could change with little or no visible diff. An event shared by parent and child could show the wrong listeners. | The page shows effective policies, retry details, idempotency and scoped contexts, events and warnings. The structural fingerprint keeps its previous meaning. |
| Rendering | Markdown searched all edges for each step and repeated transitions in the details. Mermaid searched nodes for each dependency. | Both use a path index. The step table lists transitions once. Mermaid combines parallel dependencies into one arrow. Execution details list the aliases. |
| Drawing | The Markdown pages, playground and devtools each laid out graphs their own way. The playground layout rescanned all edges for every node and recursed through the graph. | `toFlowMap` in core gives every view the same stops and lines. It indexes links once and walks iteratively. A render reads live state once per child path. |
| Reference systems | Inspecting fleet delivery required an Effect runtime. Two steps repeated the same response logic. | Hosts bind their runtime to a shared definition. Initial response and escalation share the action function. Initial scoring and rescoring retain their different state updates. |

## What to check in a diff

- **Coverage.** The first catalog covers 19 top-level definitions and 145 steps, including nested children, across the agent example, runnable workflow examples and all four systems. Example 12 provisions infrastructure. It defines no wizard. [Discovery](../../scripts/lib/discover-flows.mjs) reads TypeScript exports and imports matching definitions. The imported modules must be safe to load. See the [test guide](../../e2e/README.md) for supported exports and how to provide runtime inputs.
- **Warnings.** The initial catalog has seven `MULTIPLE_SINKS` warnings. Check whether callers rely on which branch finishes last. Intake, fleet and dungeon allow loops. Dungeon declares every phase as a possible target and has no terminal step. Its 55 cycle warnings describe possible routes, not 55 observed failures.
- **Runtime behavior.** Inspect the actual predicates, effects and service calls. Tests for both sides of a branch are still needed when the page is unchanged. Event and context schemas depend on the boundary vendor. A trusted boundary can produce an unknown payload type.
- **Package boundaries.** The HTTP OpenAPI builder consumes root schemas. Devtools and the playground consume the path-qualified manifest. The review generator stays out of the runtime entry point, React bindings, durable stores, Effect adapter and tracing. The release checks cover the declarations and packaging of all eight published packages.

## Browser coverage

The [flow index](../flows/README.md) reports runtime cases and declared routes separately. Playwright draws every map and verifies the routes cover the declared choices, event keys and recovery edges. A missing option fails the check. The explorer displays the choices for a route and the source description of each visited step. Runtime cases exercise real definitions with isolated service fixtures. The report distinguishes these checks so reviewers can tell where inputs were provided.

## Reproduce the performance checks

Run `pnpm build`, then `pnpm bench:inspect`. The benchmark measures construction, inspection, the flow map, the SVG, Mermaid and Markdown separately. It reports the median of seven runs after one warmup. The fixture is a chain of steps connected by `needs`.

On Windows with Node 24.14.0, the 1,000-step page took about 162 ms before indexing and 5–10 ms afterward. These are local rendering measurements. They exclude browser painting, workflow execution and database I/O.

The [inspection tests](../../packages/core/tests/inspect/review.test.ts) and [map tests](../../packages/core/tests/inspect/map.test.ts) bound edge reads instead of imposing machine-dependent timing limits. The [compiler regression](../../packages/core/tests/authoring/large-graph.test.ts) and map tests cover chains of 12,000 nodes.
