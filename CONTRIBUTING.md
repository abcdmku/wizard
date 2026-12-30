# Contributing

OpenWizard is a pnpm workspace. You need Node.js 22 or newer and pnpm 10. The published packages run on Node.js 20.

## Set up the repository

```sh
pnpm install
pnpm build
pnpm test
```

## Make a change

1. Add or update a focused test for changed behavior or a type contract.
2. Run the narrow package test while you work.
3. Run the repository checks before opening a pull request.
4. Add a changeset for a user-visible package change.

Examples of narrow checks:

```sh
pnpm --filter @openwizard/core test
pnpm --filter @openwizard/react test
pnpm --filter example-01-happy-path check
pnpm --filter @openwizard/docs check
```

Run the main repository checks:

```sh
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm check:api
pnpm check:docs
```

`pnpm release:check` runs the longer package, size, export, example, and documentation checks used before publishing.

## Find the right code

| Folder | Contents |
|---|---|
| `packages/core` | Wizard definitions, runtime, state, persistence, mirrors, and tests |
| `packages/react` | React bindings |
| `packages/devtools` | React inspection tools |
| `packages/durable` | Leases, fenced writes, and durable run hosting |
| `packages/drizzle` | PostgreSQL and SQLite durable stores |
| `packages/effect` | Effect task adapters |
| `packages/opentelemetry` | Run tracing |
| `packages/http` | Generated HTTP API, signed webhooks, outbound callbacks, browser client |
| `packages/docs` | Public documentation site and checked snippets |
| `examples` | Runnable projects and their tests |

## Review wizard changes

The [flow index](./docs/flows/README.md) links each generated page to its TypeScript definition. Start `pnpm flows:watch` while editing or run `pnpm flows:gen` once. Review the changed maps, guides and warnings alongside the tests for the changed hooks. Commit the pages with the source. `pnpm check:docs` includes the read-only `pnpm check:flows` check.

The CI summary links each changed page or registered definition to the reviewed commit. A change inside an imported helper can leave both unchanged, so review helper diffs too.

See the [flow review audit](./docs/design/flow-review.md) for coverage, known warnings and how to reproduce the performance measurements.

Export a named wizard from a definition module in `examples/`, `systems/` or `packages/docs/snippets/agents/`. The scanner recognizes `defineWizard` and local factories returning a definition. Children declared with their parent appear on the parent’s page. Imports run top-level code, so keep service startup in a separate file. After changing the renderer, use `pnpm docs:gen` to update both the pages and the guide snapshot.

Run `pnpm exec playwright install chromium` once. Open `pnpm test:e2e:ui` to select tests, or use `pnpm test:e2e` for a headless run. Every discovered flow gets map and route checks. Add [runtime fixtures](./e2e/README.md) for decisions hidden inside hooks. CI runs both and saves the Playwright report.

## Change the docs

The site is neutral greys, 1px lines and ordinary type sizes. **Colour only marks the status of a run**, in small icons, chips and thin edges: blue is running, amber waits, green is done and red has failed. Never fill an area with it. The colours and sizes are variables in `packages/docs/src/styles/base.css`.

Every flow is drawn by `toFlowMap` from `@openwizard/core/inspect`. On the site, `FlowMap` in `packages/docs/src/components/map` renders it, and `demos.ts` in the same folder lists the wizard behind each live example. Give a page a live example by adding an entry under its slug.

Nothing on a page may move up or down unless the reader asked for it. Reserve room for a status, a result or a button that appears later, keep changing text on one line, and scroll inside panes. A setting a reader can change goes into the View menu and is kept with `useStored`.

Write for someone who has not used a workflow engine. A page teaches one idea, in this order:

1. The title, then one sentence that says what the reader will be able to do.
2. A complete example, loaded from a tested file with a `file="packages/docs/snippets/..."` fence. Keep it under about 30 lines.
3. Three to six short statements or one small table. Cut a sentence that would not change what the reader types.
4. At most three links: the next page and the reference entry.

State each fact once in the site and link to it from other pages. Option lists belong on the reference pages in `packages/docs/pages/packages`. Word budgets, not counting code and tables: 200 for the Quickstart, 250 for a Guide page, 350 for a Production page.

Every snippet a page shows needs a test in `packages/docs/snippets` that asserts the result the page states. Write snippets the way `snippets/agents/refund.ts` is written: `needs` for hand-offs and `deps` for services. The `_meta.json` file of each folder in `packages/docs/pages` sets the order and titles of the navigation.

`README.md` and `packages/core/AGENTS.md` copy snippet files into fences with `title="..."`. After you change one of those files, run `node scripts/check-readme-quickstart.mjs --write README.md packages/core/AGENTS.md`. The export tables in the package READMEs come from `pnpm docs:gen`. Edit the doc comments in the source, not the tables.

Run both checks after changing docs:

```sh
pnpm --filter @openwizard/docs check
pnpm check:docs
```

## Add a changeset

```sh
pnpm changeset
```

Choose only the published packages whose public behavior changed. Documentation-only changes usually do not need a package release.

See [RELEASING.md](./RELEASING.md) for the maintainer release process.
