import type { Manifest, ManifestStep } from '@openwizard/core/inspect'
import { expectTypeOf, test } from 'vitest'

test('review data is optional for older manifests and contains no callable policies', () => {
  type Policies = NonNullable<Manifest['policies']>
  expectTypeOf<Policies['onFailure']>().toEqualTypeOf<'compensate' | 'halt'>()
  expectTypeOf<Policies['autoRun']>().toEqualTypeOf<'manual' | 'ready'>()
  expectTypeOf<Policies['concurrency']>().toEqualTypeOf<number | undefined>()
  expectTypeOf<ManifestStep['idempotent']>().toEqualTypeOf<true | undefined>()
  expectTypeOf<Manifest['policies']>().toEqualTypeOf<Policies | undefined>()
  expectTypeOf<NonNullable<ManifestStep['child']>['schemas']>().toEqualTypeOf<
    Manifest['schemas'] | undefined
  >()
})
