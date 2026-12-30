# <img src="./packages/docs/public/brand/symbol.svg" width="32" height="32" alt="" align="absmiddle"> OpenWizard

OpenWizard runs typed wizards and workflows in TypeScript. A step runs work, collects a form, waits for an event or a deadline, chooses a branch or runs another wizard, and a run can be saved as JSON and resumed later.

```sh
npm install @openwizard/core zod
```

```ts title="packages/docs/snippets/learn/factory.ts"
import { defineWizard } from '@openwizard/core'
import { z } from 'zod'

export const hello = defineWizard(
  { name: 'hello', context: z.object({ name: z.string() }) },
  ({ step, steps }) => {
    const greet = step({ run: ({ context }) => `Hello, ${context.name}!` })
    return steps({ greet })
  },
)

export const result = hello.runSync({ name: 'Ada' })
if (result.status === 'done') {
  // biome-ignore lint/suspicious/noConsole: display the quickstart result
  console.log(result.output)
}
```

## Review a flow

This map of a refund is drawn from [its TypeScript](./packages/docs/snippets/agents/refund.ts). A solid line always runs. A dashed line runs only if something chooses it. The [flow index](./docs/flows/README.md) has a map and a guide for every flow in this repository.

[![Map of the refund flow](./docs/flows/refund.svg)](./docs/flows/refund.md)

In your project, `toSVG(inspect(wizard))` returns this picture, and `toMarkdown(inspect(wizard))` returns the guide. Both come from `@openwizard/core/inspect` and never run the wizard. A [short Vitest test](./packages/docs/snippets/learn/review.test.ts) keeps it in sync with the code.

In this repository, `pnpm flows:watch` discovers new definitions and rewrites changed guides as you edit. Run `pnpm flows:gen` for a single refresh. Commit the guides with your code. CI checks them for drift and compiles their integration examples.

### Run the flow tests

```sh
pnpm exec playwright install chromium  # once
pnpm test:e2e:ui                       # pick a flow and run or debug its tests
```

For a quick look, `pnpm flows:ui` builds an offline explorer. Open the printed file link to search cases, inspect routes and execute a wizard with local services. The [testing guide](./e2e/README.md) explains what runs automatically and how to add inputs.

## Read next

- [Quickstart](./packages/docs/pages/getting-started.mdx). Install, define, run.
- [Guide](./packages/docs/pages/learn/index.mdx). Ten short pages, read in order.
- [Reference](./packages/docs/pages/packages/index.mdx). Every option of every package.
- [AGENTS.md for wizards](./packages/core/AGENTS.md). The model, the rules and one full example for coding agents. It ships inside `@openwizard/core`.

## Work on the repository

Node.js 22 or newer and pnpm 10.

```sh
pnpm install
pnpm build
pnpm test
pnpm --filter @openwizard/docs check
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full checks. Coding agents start with [AGENTS.md](./AGENTS.md).
