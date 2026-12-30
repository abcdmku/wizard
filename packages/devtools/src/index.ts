/**
 * @openwizard/devtools: React devtools for OpenWizard. `<Devtools>` is a docked panel that says
 * where a run is and why it is stuck. `<WizardGraph>`, `<StepInspector>`, `<EventLog>` and
 * `<Timeline>` are its parts. All of them read a `Run`, and the first three also read a `Mirror`
 * or plain data. Import `@openwizard/devtools/style.css` once for the styles.
 *
 * @packageDocumentation
 */

// biome-ignore assist/source/organizeImports: hand-grouped by concept
export { Devtools, type DevtoolsFocus, type DevtoolsProps } from './devtools/Devtools'
export type { Density, DevtoolsPane, DevtoolsView, DockPosition } from './settings/view'
export { WizardGraph, type WizardGraphProps } from './graph/WizardGraph'
export { EventLog, type EventLogProps } from './events/EventLog'
export type { EventFilter, EventKind } from './events/filter'
export { StepInspector, type StepInspectorProps } from './inspector/StepInspector'
export { Timeline, type TimelineProps } from './timeline/Timeline'
export {
  createReplayWindow,
  type ReplayState,
  type ReplayWindow,
  type ReplayWindowStore,
} from './timeline/replay-window'
// ---- values ---------------------------------------------------------------------------------
export type { RenderValue, ValueOrigin } from './values/context'
export type { Redact } from './values/redact'
// ---- live overlay ---------------------------------------------------------------------------
export { collectStatuses, overlayOf, runPhaseReader } from './status'
// ---- types ----------------------------------------------------------------------------------
export {
  type DevtoolsSource,
  type DevtoolsTheme,
  type GraphInput,
  type GraphSelection,
  isProjectedState,
  isRunSource,
  type MirrorSource,
  type ProjectedState,
  type ProjectedStep,
  type SnapshotLike,
  type StepPhase,
  type StepStatusInfo,
  type StepStatusMap,
  stepKey,
  type RunSource,
} from './types'
