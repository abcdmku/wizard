/** The packages the reader's code can import, with a `defineWizard` that reports every run. */
import type { AnyWizardDefinition } from '@openwizard/core'
import * as core from '@openwizard/core'
import * as inspectModule from '@openwizard/core/inspect'
import * as mirror from '@openwizard/core/mirror'
import * as testing from '@openwizard/core/testing'
import * as zod from 'zod'
import type { LiveRun } from './recorder'
import type { HostModules } from './sandbox-link'

type Options = Readonly<Record<string, unknown>>

/** Runtime modules have erased types. The editor still checks the reader's real wizard types. */
interface SandboxWizard extends AnyWizardDefinition {
  create(input: unknown, options?: Options): LiveRun
  createAsync(input: unknown, options?: Options): Promise<LiveRun>
  resume(snapshot: unknown, options?: Options): LiveRun
  resumeAsync(snapshot: unknown, options?: Options): Promise<LiveRun>
}

const METHODS = ['create', 'createAsync', 'resume', 'resumeAsync'] as const

export const isWizard = (value: unknown): value is SandboxWizard =>
  typeof value === 'object' &&
  value !== null &&
  'steps' in value &&
  'name' in value &&
  METHODS.every((method) => typeof Reflect.get(value, method) === 'function')

export function hostModules(onRun: (run: LiveRun, options: Options) => void): HostModules {
  const tracked = new WeakSet<SandboxWizard>()

  /** Changes the wizard itself, because `run.wizard` has to be the wizard the code exports. */
  const track = (wizard: SandboxWizard): SandboxWizard => {
    if (tracked.has(wizard)) return wizard
    tracked.add(wizard)
    const { create, createAsync, resume, resumeAsync } = wizard
    const report = (run: LiveRun, options: Options = {}) => {
      onRun(run, options)
      return run
    }
    const createTracked: SandboxWizard['createAsync'] = async (input, options) =>
      report(await createAsync.call(wizard, input, options), options)
    Object.assign(wizard, {
      create: (input: unknown, options?: Options) =>
        report(create.call(wizard, input, options), options),
      createAsync: createTracked,
      resume: (snapshot: unknown, options?: Options) =>
        report(resume.call(wizard, snapshot, options), options),
      resumeAsync: async (snapshot: unknown, options?: Options) =>
        report(await resumeAsync.call(wizard, snapshot, options), options),
      // The built-in `run` does not go through the public `createAsync`, so it would go unseen.
      run: async (input: unknown, options?: Options) => {
        const run = await createTracked(input, options)
        try {
          await run.start()
          return await run.awaitOutcome()
        } finally {
          run.dispose()
        }
      },
    })
    const provide: unknown = Reflect.get(wizard, 'provide')
    if (typeof provide === 'function')
      Object.assign(wizard, {
        provide: (...args: unknown[]) => {
          const provided: unknown = Reflect.apply(provide, wizard, args)
          return isWizard(provided) ? track(provided) : provided
        },
      })
    return wizard
  }

  return {
    '@openwizard/core': {
      ...core,
      defineWizard: (...args: unknown[]) => {
        const wizard: unknown = Reflect.apply(core.defineWizard, undefined, args)
        if (!isWizard(wizard)) throw new Error('defineWizard did not return a wizard')
        return track(wizard)
      },
    },
    '@openwizard/core/inspect': { ...inspectModule },
    '@openwizard/core/mirror': { ...mirror },
    '@openwizard/core/testing': { ...testing },
    zod: { ...zod },
  }
}
