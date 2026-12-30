import { inspect, type Manifest } from '@openwizard/core/inspect'
import { useMemo } from 'react'
import type { GraphInput } from '../types'

export function useGraph({ graph, wizard }: GraphInput): Manifest | undefined {
  return useMemo(
    () => graph ?? (wizard === undefined ? undefined : inspect(wizard)),
    [graph, wizard],
  )
}
