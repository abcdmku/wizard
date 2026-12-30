# OpenWizard documentation

The pages live in [`pages`](./pages). A code fence with a `file` attribute loads its content from a tested file under [`snippets`](./snippets).

| Section | Folder | Read |
|---|---|---|
| Quickstart | `pages/getting-started.mdx` | [Quickstart](./pages/getting-started.mdx) |
| Guide | `pages/learn` | [Steps](./pages/learn/index.mdx), then the next nine pages in order |
| Production | `pages/advanced` | [Production checklist](./pages/advanced/index.mdx) |
| Reference | `pages/packages` | [Packages](./pages/packages/index.mdx) |
| Examples | `pages/examples.mdx` | [Examples](./pages/examples.mdx) |

## Run the site

From the repository root:

```sh
pnpm install
pnpm build
pnpm docs:dev
```

The site opens at `http://localhost:3000`.

## Test a flow on the site

Open a flow and select its test count, or link directly to `/flows/refund/#tests`. Each row runs a real [end-to-end case](../../e2e/README.md) with simulated services. The browser loads the matching fixture module on the first run. A test passes when the workflow behaves as expected, including when it should halt.

Select an input row to compare the cases that share those inputs. For example, the [refund cases](../../e2e/fixtures/orders.cases.ts) show which payment attempts succeed or fail. The [fulfillment cases](../../e2e/fixtures/fulfillment.cases.ts) show what to undo if a carrier declines a shipment or a payment times out. **Run all** runs every input group. Filtering narrows both the comparison and the set of cases to run.

## Check a change

```sh
pnpm --filter @openwizard/docs check
pnpm check:docs
```

The first command type-checks the snippets, runs their tests, checks internal links and builds every page. The second checks the export tables, the imports in code fences and the root quickstart.

After building the site, run `pnpm test:docs-ui` from the repository root to test touch controls, layout and scrolling in Chromium. Install the browser once with `pnpm exec playwright install chromium`. To check WebKit too, install it with `pnpm exec playwright install webkit` and run `pnpm test:docs-ui --browser=webkit`.

While you write, run one check at a time:

```sh
pnpm --filter @openwizard/docs exec tsc --noEmit -p tsconfig.test.json
pnpm --filter @openwizard/docs check:snippets
pnpm --filter @openwizard/docs check:links
```

[CONTRIBUTING.md](../../CONTRIBUTING.md#change-the-docs) has the rules for writing a page.
