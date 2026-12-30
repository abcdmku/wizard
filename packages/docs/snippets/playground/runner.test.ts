import type * as Core from '@openwizard/core'
import { beforeEach, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { MonacoApi } from '../../src/components/playground/monaco-setup'
import { createRunner, type PlaygroundRunner } from '../../src/components/playground/runner'
import type { HostModules } from '../../src/components/playground/sandbox-link'

const importCode = vi.hoisted(() => vi.fn())
const compiled = vi.hoisted(() => ({ problems: [] as unknown[] }))
vi.mock('../../src/components/playground/sandbox-link', () => ({
  linkAndImport: importCode,
  SandboxError: class extends Error {},
}))
vi.mock('../../src/components/playground/sandbox-transpile', () => ({
  transpileFiles: async () => ({
    modules: new Map([['main.ts', { code: '', map: '' }]]),
    problems: compiled.problems,
  }),
}))

const api = {} as MonacoApi
const files = ['main.ts']
const story = (runner: PlaygroundRunner) =>
  runner
    .getSnapshot()
    .moments.map(({ sentence: { subject, text } }) => (subject ? `${subject} ${text}` : text))

/** Stands in for the browser's module loader: `code` gets the packages the sandbox provides. */
const execute = (code: (core: typeof Core) => Promise<object>) =>
  importCode.mockImplementation(
    async (_modules: unknown, host: HostModules) =>
      new Map([['main.ts', await code(host['@openwizard/core'] as unknown as typeof Core)]]),
  )

const defineApproval = ({ defineWizard }: typeof Core) =>
  defineWizard(
    {
      name: 'approval',
      context: z.object({}),
      events: { decided: z.object({ by: z.string() }) },
    },
    ({ step, steps }) => {
      const decision = step({
        waitFor: { decided: ({ payload }) => ({ done: payload }) },
        timeout: { after: '2h', next: 'expired' },
      })
      const approved = step({ needs: { decision }, run: ({ needs }) => `by ${needs.decision.by}` })
      const expired = step({ run: () => 'nobody answered' })
      return steps({ decision, approved, expired }, { start: 'decision' })
    },
  )

beforeEach(() => {
  importCode.mockReset()
  compiled.problems = []
})

it('discards a slow compile when the reader changes examples', async () => {
  const runner = createRunner()
  const update = vi.fn()
  runner.subscribe(update)
  const pending = runner.run(files, api)
  runner.dispose()
  await pending
  expect(importCode).not.toHaveBeenCalled()
  expect(update).not.toHaveBeenCalled()
})

it('does not run code with a syntax error', async () => {
  compiled.problems = [{ message: "'}' expected.", kind: 'syntax' }]
  const runner = createRunner()
  await runner.run(files, api)
  await Promise.resolve()
  expect(importCode).not.toHaveBeenCalled()
  expect(runner.getSnapshot()).toMatchObject({
    status: 'error',
    problems: [{ message: "'}' expected." }],
  })
  runner.dispose()
})

it('records a run that wizard.run() creates and disposes itself', async () => {
  execute(async (core) => {
    const hello = core.defineWizard({ name: 'hello', context: z.object({}) }, ({ step, steps }) =>
      steps({ greet: step({ run: () => 'Hello' }) }),
    )
    await hello.run({})
    return { hello }
  })
  const runner = createRunner()
  await runner.run(files, api)
  await Promise.resolve()
  expect(story(runner)).toEqual([
    'The run started',
    'Greet started',
    'Greet finished',
    'The run finished',
  ])
  expect(
    runner
      .getSnapshot()
      .moments.map(({ phase }) => phase)
      .at(-1),
  ).toBe('done')
  runner.dispose()
})

it('lets the reader answer a wait differently after the code has finished', async () => {
  execute(async (core) => {
    const approval = defineApproval(core)
    const run = approval.create({})
    await run.start()
    await run.send('decided', { by: 'Ada' })
    await run.awaitResult()
    run.dispose()
    return { approval }
  })
  const runner = createRunner()
  await runner.run(files, api)
  await Promise.resolve()
  const { moments, answers } = runner.getSnapshot()
  expect(moments.at(-1)?.sentence.value).toBe('by Ada')
  expect(answers.get('decided')).toEqual({ by: 'Ada' })

  const wait = moments.findIndex(({ sentence }) => sentence.tone === 'waiting')
  await runner.answer(wait, { kind: 'event', event: 'decided', payload: { by: 'Grace' } })
  await vi.waitFor(() =>
    expect(runner.getSnapshot().moments.at(-1)?.sentence.value).toBe('by Grace'),
  )
  expect(story(runner)).toContain('A new process picked up the snapshot')

  await runner.answer(wait, { kind: 'skip', ms: 2 * 3_600_000 })
  await vi.waitFor(() =>
    expect(runner.getSnapshot().moments.at(-1)?.sentence.value).toBe('nobody answered'),
  )
  expect(story(runner)).toContain('Decision ran out of time')
  runner.dispose()
})

it('shows the end of a process that stops while its run waits', async () => {
  execute(async (core) => {
    const approval = defineApproval(core)
    await approval.run({})
    return { approval }
  })
  const runner = createRunner()
  await runner.run(files, api)
  await Promise.resolve()
  expect(
    runner
      .getSnapshot()
      .moments.map(({ phase }) => phase)
      .slice(-2),
  ).toEqual(['waiting', 'dead'])
  runner.dispose()
})

it('hands an answer to the code that is still waiting for it', async () => {
  execute(async (core) => {
    const approval = defineApproval(core)
    const run = approval.create({})
    await run.start()
    const result = await run.awaitResult()
    if (result.status === 'done') console.log('main.ts got', result.output)
    return { approval }
  })
  const runner = createRunner()
  const running = runner.run(files, api)
  await vi.waitFor(() => expect(story(runner)).toContain('Decision is waiting for decided'))
  const last = runner.getSnapshot().moments.length - 1
  await runner.answer(last, { kind: 'event', event: 'decided', payload: { by: 'Grace' } })
  await running
  await Promise.resolve()
  expect(runner.getSnapshot().prints.map(({ text }) => text)).toEqual(['main.ts got by Grace'])
  expect(story(runner)).not.toContain('A new process picked up the snapshot')
  runner.dispose()
})
