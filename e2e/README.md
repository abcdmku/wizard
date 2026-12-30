# Test a workflow

Run this from the repository root and open the address it prints.

```sh
pnpm flows:ui
```

The page works offline. It lists every workflow and runs every test case in your browser, with local services in place of real ones. No server, Docker or credentials are needed.

- **Run everything.** Each tick in the table is one case. A failure appears in the summary and in the list on the right, with its error, a link and a button that copies a report for an issue.
- **Open a workflow.** The tests are on the left, the map is in the middle and the details are on the right. Drag the lines between them, or hide a side.
- **Choose a case.** It runs, and the map shows the path it took. Play it back or step through it, and select a step to see what it received and returned.
- **Find what is not tested.** With no case selected, each step says how many cases reached it. The details list the steps and choices that no case took.
- **Narrow the routes.** Choose an outcome at a step on the map, or the last step above the list. The list keeps the routes that match.
- **Compare.** Point at a second case or route and press the arrows, or press `C`. The map shows both outcomes for every step and marks the steps that differ.
- **Catch a flaky case.** Repeat 25 times stops at the first failure and keeps its path.

The address holds the workflow, case, filters and comparison, so a link shows someone else the same thing. The View menu holds the theme, density, replay speed and the number of cases that run at once. The browser remembers those.

| Key | What it does |
| --- | --- |
| `/` | Find a step, or filter the workflows |
| `Ctrl K` | Search workflows, steps, events, cases and routes |
| Up, Down | Move between steps or cases |
| Left, Right | Fold or unfold a child wizard |
| `,` and `.` | Step back and forward |
| `P` | Play or pause |
| `Escape` | Clear the search, then the step, then the comparison, then the case |

Run `pnpm flows:ui` again after you change a workflow or a case.

## Run the same tests in the terminal

Install the browser once with `pnpm exec playwright install chromium`.

| Goal | Command |
| --- | --- |
| Run every test | `pnpm test:e2e` |
| Run one workflow | `pnpm test:e2e --grep "@refund "` |
| Pick and debug tests | `pnpm test:e2e:ui` |
| Read the last report | `pnpm test:e2e:report` |

CI uploads the report as `flow-test-report`. A failed test includes a screenshot and a trace.

## What the tests prove

| Test | What happens |
| --- | --- |
| Case | The real wizard runs in Chromium. The case supplies services, forms, events and a virtual clock, and checks the results and side effects. |
| Routes | The page lights every planned route. The test compares the lit steps, lines and choices with the plan. No hook runs. It fails if a declared target, event, deadline or fallback is missing from all routes. |
| Map | Every step has a stop, and each stop is level with its label. |
| Page | Filters, comparison, replay, settings and links work, on a desktop and on a phone. |
| Layout | Nothing moves up or down during a full run, a failure, a replay or a selection. |

A route is a possibility. Only a case tells you what a hook decides. In [checkout](../docs/flows/09-checkout.md) the plan has four routes, from two payment outcomes and two destinations. The hook only ever takes two of them, and the two [cases](./fixtures/orders.cases.ts) check those.

The [planner](../scripts/lib/flow-paths.mjs) follows parallel steps together, respects joins and visits child wizards. A route stops when it returns to an earlier step. Above 256 combinations it samples each decision on its own, and the page says so.

## Add a case

Create `e2e/fixtures/<feature>.cases.ts` and default-export an array of [RuntimeCase](./types.ts) objects. Each one has the imported `wizard`, a unique `title`, an `example` and an async `run()` that returns a short result. Use [check](./check.ts) for assertions and dispose the runs you create in `finally`.

The docs group cases by `example.inputs`. Use the same three column names in the same order throughout a flow. Give each group a short `note` explaining the rule. For each case, pair the expected `outcome` with either a `when` describing the scenario or an `attempts` array where `true` means the attempt succeeded.

- Copy the [greeting and invoice cases](./fixtures/basics.cases.ts) for a first case or a retry.
- Use [matrix](./matrix.ts) for every combination of a few inputs, as the [intake cases](./fixtures/intake.cases.ts) do.
- When one choice rules out another, generate only the valid ones, as the [pipeline cases](./fixtures/pipelines.cases.ts) do.

Cases of different workflows run side by side in one browser tab, so keep state inside `run()` and do not import Node modules or credentials. The page and Playwright find new files by themselves.

## Add a workflow

1. Export a constant made with `defineWizard` from a module in `examples/`, `systems/` or `packages/docs/snippets/agents/`. The module is imported, so keep servers, connections and calls to `run` out of it.
2. Run `pnpm flows:gen`, or `pnpm flows:watch` while you edit.
3. Open the new page in [docs/flows](../docs/flows/README.md) and commit it with its picture. `pnpm check:docs` fails when they are out of date.
