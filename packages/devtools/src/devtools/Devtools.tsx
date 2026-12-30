/** `<Devtools>`: a docked panel that says where a run is and why it is stuck. */

import type { ReactElement, ReactNode } from 'react'
import { useCallback, useState } from 'react'
import { useEventBuffer } from '../events/event-buffer'
import { useSettings } from '../settings/use-settings'
import type { DevtoolsView } from '../settings/view'
import { useReplayWindow } from '../timeline/replay-window'
import {
  type DevtoolsSource,
  type GraphInput,
  type GraphSelection,
  isRunSource,
  type MirrorSource,
  type RunSource,
} from '../types'
import type { RenderValue } from '../values/context'
import type { Redact } from '../values/redact'
import { Closed } from './Closed'
import { MirrorPanel, RunPanel } from './Panel'
import { useHotkey } from './use-hotkey'

/** What the panel shows when it asks for `actions`. @public */
export interface DevtoolsFocus {
  /** Status of the run, such as `'halted'`. `undefined` until a mirror receives a state. */
  readonly status: string | undefined
  /** The step in the step pane. */
  readonly step: GraphSelection | null
  /** The timeline shows an earlier moment. */
  readonly isPast: boolean
}

/**
 * `<Devtools>` props. `source` is a `Run` or a `Mirror`. A mirror also needs `wizard` or `graph`,
 * and a run brings its own.
 * @public
 */
export interface DevtoolsProps extends GraphInput {
  readonly source: DevtoolsSource
  /**
   * The input `wizard.create` received. With it the timeline reaches the first event of a run that
   * started before the panel mounted.
   */
  readonly context?: unknown
  /** Replaces the name of the wizard. */
  readonly title?: string
  /** How many events the panel keeps. */
  readonly maxEvents?: number
  /** Opens and closes the panel (`ctrl+shift+d`), or `false` for none. */
  readonly hotkey?: string | false
  /** Settings the app holds. A reader can only change the others. */
  readonly view?: Partial<DevtoolsView>
  /** What the other settings start as. */
  readonly defaultView?: Partial<DevtoolsView>
  /** Receives all settings after each change. */
  readonly onViewChange?: (view: DevtoolsView) => void
  /** Where `localStorage` remembers the settings, or `false` to forget them. */
  readonly storageKey?: string | false
  /** Buttons of the app, such as Retry. They sit at the end of the header. */
  readonly actions?: (focus: DevtoolsFocus) => ReactNode
  /** Draws inputs and outputs. Return `undefined` to keep the JSON view. */
  readonly renderValue?: RenderValue
  /** Hides values everywhere in the panel, also in sentences and copied text. */
  readonly redact?: Redact
}

/**
 * A panel over a running app. The top says where the run is and why. Below it are the timeline,
 * the map, the step in question and the events. Closed, it is a small button with the same
 * sentence. Over a `Mirror` it shows the projected state, without the timeline and events.
 * @public
 */
export function Devtools(props: DevtoolsProps): ReactElement {
  const { source } = props
  return isRunSource(source) ? (
    <RunDevtools {...props} run={source} />
  ) : (
    <MirrorDevtools {...props} mirror={source} />
  )
}

/** Records the run from the moment it mounts, so closing the panel loses nothing. */
function RunDevtools({ run, ...props }: DevtoolsProps & { readonly run: RunSource }) {
  const { toggle, ...panel } = usePanel(props)
  const buffer = useEventBuffer(run, props.maxEvents)
  const store = useReplayWindow(run, {
    context: props.context,
    ...(props.maxEvents === undefined ? {} : { maxEvents: props.maxEvents }),
  })
  const graph = { ...props, ...((props.graph ?? props.wizard) ? {} : { wizard: run.wizard }) }
  if (!panel.settings.view.open) return <Closed {...graph} {...panel} onOpen={toggle} />
  return <RunPanel {...graph} {...panel} run={run} buffer={buffer} store={store} onClose={toggle} />
}

function MirrorDevtools({ mirror, ...props }: DevtoolsProps & { readonly mirror: MirrorSource }) {
  const { toggle, ...panel } = usePanel(props)
  if (!panel.settings.view.open) return <Closed {...props} {...panel} onOpen={toggle} />
  return <MirrorPanel {...props} {...panel} mirror={mirror} onClose={toggle} />
}

function usePanel(props: DevtoolsProps) {
  const { hotkey = 'ctrl+shift+d' } = props
  const settings = useSettings(props)
  /** The reader just opened or closed the panel, so the keyboard moves with it. */
  const [takesFocus, setTakesFocus] = useState(false)
  const { change } = settings
  const { open } = settings.view
  const toggle = useCallback(() => {
    setTakesFocus(true)
    change({ open: !open })
  }, [change, open])
  useHotkey(hotkey, toggle)
  return { settings, toggle, takesFocus }
}
