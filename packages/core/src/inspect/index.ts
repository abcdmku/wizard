/**
 * @openwizard/core/inspect — describe a wizard without running it. `inspect(wizard)` returns the
 * manifest: structure, prose, JSON Schemas, warnings and a fingerprint. The rest reads a manifest:
 *
 * - `toSVG` draws it as a map in one file, and `toFlowMap` returns the geometry to draw your own.
 * - `stepsAround` lists the steps that can lead to a step and those that can follow it.
 * - `toMarkdown` writes it as a page, and `toMermaid` draws it where images are not an option.
 *
 * `toJSONSchema` converts one boundary. `formatTrace` and `traceLine` make run events readable.
 *
 * @packageDocumentation
 */

export type { ManifestWarning } from '../authoring/compile'
export { type StepsAround, stepsAround } from './around'
export { inspect } from './graph'
export { toJSONSchema } from './json-schema'
export {
  type FlowMap,
  type FlowMapChild,
  type FlowMapOptions,
  type FlowMapStop,
  type FlowMapTrack,
  toFlowMap,
} from './map'
export { toMarkdown } from './markdown'
export { toMermaid } from './mermaid'
export { type SVGOptions, toSVG } from './svg'
export { formatTrace, type TraceLine, traceLine } from './trace'
export type {
  GraphEach,
  GraphNeed,
  GraphRetry,
  JSONSchema,
  Manifest,
  ManifestEdge,
  ManifestStep,
} from './types'
