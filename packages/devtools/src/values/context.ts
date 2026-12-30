import { createContext, type ReactNode } from 'react'
import type { Redact } from './redact'

/** Which value `renderValue` receives. @public */
export interface ValueOrigin {
  readonly step: string
  readonly path: readonly string[]
  readonly field: 'input' | 'output'
}

/** Draws a value of a step. Return `undefined` to keep the JSON view. @public */
export type RenderValue = (value: unknown, origin: ValueOrigin) => ReactNode

export interface ValueRules {
  readonly redact?: Redact | undefined
  readonly renderValue?: RenderValue | undefined
}

export const ValuesContext = createContext<ValueRules>({})
