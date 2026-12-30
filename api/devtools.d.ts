import { CSSProperties, ReactElement, ReactNode } from "react";
import { AnyWizardDefinition, Explanation, RunEvent, Snapshot, StepKind, StepStatus } from "@openwizard/core";
import { Manifest } from "@openwizard/core/inspect";
//#region src/events/filter.d.ts
/**
 * A group of events. `all` is every event a reader would notice, and `raw` adds the bookkeeping
 * of the machine.
 * @public
 */
type EventKind = 'all' | 'steps' | 'failures' | 'events' | 'data' | 'raw';
/** What `EventLog` shows. Leave a field out to show everything. @public */
interface EventFilter {
  /** Part of the sentence, the event type or the child path. */
  readonly text?: string;
  /** Step key. Events inside the child wizard of the step count too. */
  readonly step?: string;
  readonly kind?: EventKind;
}
//#endregion
//#region src/types.d.ts
/**
 * Colour scheme of the devtools: `'system'` follows `prefers-color-scheme`, the others force it
 * (`data-theme` on the root element; every colour is a `--owd-*` CSS variable).
 * @public
 */
type DevtoolsTheme = 'light' | 'dark' | 'system';
/**
 * Live phase of a step as `run.explain(step).phase` / `ClientStepState.phase` report it
 * (`ready`, `running`, `retrying`, `waiting`, …).
 * @public
 */
type StepPhase = NonNullable<Explanation['phase']>;
/**
 * Live facts of one step for the map: its stored `status` and, when known, its `phase`. `note`
 * replaces the words beside the stop, for example `Done in 1.2 s` instead of `Done`. The times
 * draw its bar.
 * @public
 */
interface StepStatusInfo {
  readonly status: StepStatus;
  readonly phase?: StepPhase;
  readonly note?: string;
  readonly enteredAt?: number;
  readonly endedAt?: number;
}
/**
 * Statuses keyed by step key (`stepKey(path, id)`: the step id for the root wizard,
 * `'fulfil/pick'` for an ordinary child or `'batch/0/pick'` for a mapped child). Built with
 * `collectStatuses()` from a run snapshot or a projected (`ClientState`) state, or by hand.
 * @public
 */
type StepStatusMap = Readonly<Record<string, StepStatusInfo>>;
/**
 * What selecting a stop reports: the step `id`, the run `path` of its wizard and the combined
 * `key` (`stepKey(path, id)`).
 * Mapped children carry their input index after the owning step, e.g. `['batch', '0']`.
 * @public
 */
interface GraphSelection {
  readonly id: string;
  readonly path: readonly string[];
  readonly key: string;
}
/**
 * The key of a step in a `StepStatusMap` / graph selection: `[...path, id].join('/')` — the bare
 * id for a root step, `'fulfil/pick'` for a nested one.
 * @public
 */
declare function stepKey(path: readonly string[], id: string): string;
/**
 * A run snapshot as the devtools walk it: the (typed-erased) state plus the live children by
 * child step id. `Run.getSnapshot()` of any wizard returns one.
 * @public
 */
interface SnapshotLike {
  readonly state: Snapshot<AnyWizardDefinition>['state'];
  readonly children: Readonly<Record<string, SnapshotLike | undefined>>;
}
/**
 * The structural view of a `Run` the devtools read (`Run<F>` of any wizard satisfies it):
 * identity, the wizard, state / snapshot, the two subscriptions, the bounded log, `explain` and
 * the live child handles.
 * @public
 */
interface RunSource {
  readonly id: string;
  readonly wizard: AnyWizardDefinition;
  getState(): Snapshot<AnyWizardDefinition>['state'];
  getSnapshot(): SnapshotLike;
  subscribe(listener: () => void): () => void;
  observe(listener: (event: RunEvent) => void): () => void;
  log(): readonly RunEvent[];
  explain(step: string): Explanation;
  /** Live child, optionally selected by mapped item key or index. Throws when it is not live. */
  child(step: string, keyOrIndex?: number | string): Pick<RunSource, 'explain' | 'child'>;
}
/**
 * The structural view of a `Mirror` the devtools read (`Mirror<P>` of any projection satisfies
 * it): the projected state (`null` before the first frame), its subscription and the frame
 * identity. Events, `explain` and the timeline need a run. A mirror shows the map (with `wizard`
 * or `graph`) and the projected step facts.
 * @public
 */
interface MirrorSource {
  getSnapshot(): unknown;
  subscribe(listener: () => void): () => void;
  readonly instanceId: string | null;
  readonly epoch: number | null;
  readonly seq: number | null;
  readonly connected: boolean;
}
/**
 * What the components accept as `source`: a live `Run` or a `Mirror`.
 * @public
 */
type DevtoolsSource = RunSource | MirrorSource;
/**
 * True for a `RunSource` (it has `getState` / `log` / `explain`); false for a Mirror (which
 * also has `observe`).
 * @public
 */
declare function isRunSource(source: DevtoolsSource): source is RunSource;
/**
 * The projected step facts a `ClientState` carries for every step (`ClientStepState` base) plus
 * the optional exposures, as the devtools read them without knowing the projection.
 * @public
 */
interface ProjectedStep {
  readonly id: string;
  readonly kind: StepKind;
  readonly status: StepStatus;
  readonly phase?: StepPhase;
  readonly attempt: number;
  readonly input?: unknown;
  readonly output?: unknown;
  readonly issues?: readonly unknown[];
  readonly error?: unknown;
  /** A `ChildSummary` (`child: true`) or a nested `ProjectedState` (`child: { … }`). */
  readonly child?: unknown;
}
/**
 * A projected (`ClientState`) state as the devtools read it: `status`, `current`, the exposed
 * `context` keys and the per-step facts.
 * @public
 */
interface ProjectedState {
  readonly status: string;
  readonly current: string | null;
  readonly context?: unknown;
  readonly steps: Readonly<Record<string, ProjectedStep>>;
  readonly seq?: number;
  readonly instanceId?: string;
  readonly epoch?: number;
  readonly output?: unknown;
}
/**
 * True when a Mirror's projected value looks like a `ClientState` (an `expose` projection):
 * `status`, `current` and a `steps` map. A `select` projection's value may be anything else.
 * @public
 */
declare function isProjectedState(value: unknown): value is ProjectedState;
/**
 * The static graph the components draw: a ready `Manifest` (`inspect(wizard)`, plain JSON — a
 * client can receive it from the server) or the wizard itself (`inspect` is called for you);
 * `graph` wins when both are given.
 * @public
 */
interface GraphInput {
  readonly graph?: Manifest;
  readonly wizard?: AnyWizardDefinition;
}
//#endregion
//#region src/settings/view.d.ts
/** Where the `<Devtools>` panel docks. @public */
type DockPosition = 'bottom' | 'left' | 'right';
/** A part of the panel below the timeline. @public */
type DevtoolsPane = 'map' | 'step' | 'events';
/** `comfortable` shows what each step is for. `compact` is one line per step. @public */
type Density = 'comfortable' | 'compact';
/**
 * The settings of `<Devtools>`. Fix one with `view`, or give it a first value with `defaultView`.
 * All but `selected`, `find` and `filter` are remembered.
 * @public
 */
interface DevtoolsView {
  readonly open: boolean;
  readonly position: DockPosition;
  /** Pixels, while docked to the bottom. */
  readonly height: number;
  /** Pixels, while docked to a side. */
  readonly width: number;
  /** Fill the window. */
  readonly full: boolean;
  /** The panes to show, in order. */
  readonly panes: readonly DevtoolsPane[];
  /** Room of each pane, relative to the others. */
  readonly paneSizes: Readonly<Record<DevtoolsPane, number>>;
  readonly theme: DevtoolsTheme;
  readonly density: Density;
  /** Fade the steps that the selected one is not connected to. */
  readonly focus: boolean;
  /** Draw child wizards as one row. */
  readonly fold: boolean;
  /** Child wizards that differ from `fold`, by step key. `true` is folded. */
  readonly folds: Readonly<Record<string, boolean>>;
  /** Keep the active step in view while the run moves. */
  readonly follow: boolean;
  /** Step key. `null` shows the step that holds the run. */
  readonly selected: string | null;
  /** Text to find a step by. */
  readonly find: string;
  readonly filter: EventFilter;
}
//#endregion
//#region src/values/redact.d.ts
/**
 * Called for every field of an input, output or error, like the replacer of `JSON.stringify`.
 * Returns what may be shown.
 * @public
 */
type Redact = (key: string, value: unknown) => unknown;
//#endregion
//#region src/values/context.d.ts
/** Which value `renderValue` receives. @public */
interface ValueOrigin {
  readonly step: string;
  readonly path: readonly string[];
  readonly field: 'input' | 'output';
}
/** Draws a value of a step. Return `undefined` to keep the JSON view. @public */
type RenderValue = (value: unknown, origin: ValueOrigin) => ReactNode;
//#endregion
//#region src/devtools/Devtools.d.ts
/** What the panel shows when it asks for `actions`. @public */
interface DevtoolsFocus {
  /** Status of the run, such as `'halted'`. `undefined` until a mirror receives a state. */
  readonly status: string | undefined;
  /** The step in the step pane. */
  readonly step: GraphSelection | null;
  /** The timeline shows an earlier moment. */
  readonly isPast: boolean;
}
/**
 * `<Devtools>` props. `source` is a `Run` or a `Mirror`. A mirror also needs `wizard` or `graph`,
 * and a run brings its own.
 * @public
 */
interface DevtoolsProps extends GraphInput {
  readonly source: DevtoolsSource;
  /**
   * The input `wizard.create` received. With it the timeline reaches the first event of a run that
   * started before the panel mounted.
   */
  readonly context?: unknown;
  /** Replaces the name of the wizard. */
  readonly title?: string;
  /** How many events the panel keeps. */
  readonly maxEvents?: number;
  /** Opens and closes the panel (`ctrl+shift+d`), or `false` for none. */
  readonly hotkey?: string | false;
  /** Settings the app holds. A reader can only change the others. */
  readonly view?: Partial<DevtoolsView>;
  /** What the other settings start as. */
  readonly defaultView?: Partial<DevtoolsView>;
  /** Receives all settings after each change. */
  readonly onViewChange?: (view: DevtoolsView) => void;
  /** Where `localStorage` remembers the settings, or `false` to forget them. */
  readonly storageKey?: string | false;
  /** Buttons of the app, such as Retry. They sit at the end of the header. */
  readonly actions?: (focus: DevtoolsFocus) => ReactNode;
  /** Draws inputs and outputs. Return `undefined` to keep the JSON view. */
  readonly renderValue?: RenderValue;
  /** Hides values everywhere in the panel, also in sentences and copied text. */
  readonly redact?: Redact;
}
/**
 * A panel over a running app. The top says where the run is and why. Below it are the timeline,
 * the map, the step in question and the events. Closed, it is a small button with the same
 * sentence. Over a `Mirror` it shows the projected state, without the timeline and events.
 * @public
 */
declare function Devtools(props: DevtoolsProps): ReactElement;
//#endregion
//#region src/graph/WizardGraph.d.ts
/**
 * `<WizardGraph>` props: the wizard (`graph` from `inspect(wizard)`, or `wizard`) and where a run
 * is on it (`statuses`, `childPaths` and `activeStep` from `collectStatuses`). The map keeps
 * `selected`, `folds` and `find` itself unless you pass them.
 * @public
 */
interface WizardGraphProps extends GraphInput {
  /** Key of the step the run is at (`stepKey(path, id)`). */
  readonly activeStep?: string | null;
  /** Live statuses by step key (see `collectStatuses`). Without them the map shows the plan. */
  readonly statuses?: StepStatusMap;
  /** Live child run paths from `collectStatuses()`. A mapped child gets one block per item. */
  readonly childPaths?: readonly (readonly string[])[];
  /** The time the bars of unfinished steps reach. Defaults to the clock. */
  readonly now?: number;
  /** Selected step key, or `null` for none. */
  readonly selected?: string | null;
  /** Receives the step, or `null` when the selected one is pressed again. */
  readonly onSelect?: (selection: GraphSelection | null) => void;
  /** Show what each step is for, or one line per step. Defaults to `'comfortable'`. */
  readonly density?: Density;
  /** Fade the steps that the selected one is not connected to (default `true`). */
  readonly focus?: boolean;
  /** Draw every child wizard as one row (default `false`). */
  readonly fold?: boolean;
  /** Child wizards that differ from `fold`, by step key. `true` is folded. */
  readonly folds?: Readonly<Record<string, boolean>>;
  readonly onFoldsChange?: (folds: Readonly<Record<string, boolean>>) => void;
  /** Keeps the steps with this text and fades the rest. */
  readonly find?: string;
  readonly onFindChange?: (text: string) => void;
  /** Show the find box (default `true`). */
  readonly showFind?: boolean;
  /** Scroll to `activeStep` as it changes, until the reader scrolls (default `true`). */
  readonly follow?: boolean;
  readonly theme?: DevtoolsTheme;
  readonly className?: string;
  readonly style?: CSSProperties;
}
/**
 * The map of a wizard, one row per step from top to bottom. A solid line always runs and a dashed
 * one runs only when something picks it. With `statuses`, each row says what its step is doing
 * and a bar shows when it was at work.
 * @public
 */
declare function WizardGraph(props: WizardGraphProps): ReactElement;
//#endregion
//#region src/events/EventLog.d.ts
/**
 * `<EventLog>` props: a live `source` (a run) or a static `events` array. The log keeps `filter`
 * itself unless you pass it. `onSelect` receives the pressed event and `selectedSeq` marks a row.
 * `maxRows` limits the live buffer (2000 by default).
 * @public
 */
interface EventLogProps {
  readonly source?: RunSource;
  readonly events?: readonly RunEvent[];
  readonly filter?: EventFilter;
  readonly onFilterChange?: (filter: EventFilter) => void;
  /** Show the filters (default `true`). */
  readonly showFilter?: boolean;
  readonly onSelect?: (event: RunEvent) => void;
  readonly selectedSeq?: number | null;
  readonly maxRows?: number;
  readonly redact?: Redact;
  readonly theme?: DevtoolsTheme;
  readonly className?: string;
  readonly style?: CSSProperties;
}
/**
 * The story of a run: a sentence for each event a reader would notice, live from `source` or
 * from the given `events`. Press a row to select it (`onSelect(event)`).
 * @public
 */
declare function EventLog(props: EventLogProps): ReactElement;
//#endregion
//#region src/inspector/StepInspector.d.ts
/**
 * `<StepInspector>` props: the `source` (a run or a mirror), the `step` id and the run `path` of
 * its wizard (`[]` is the root). Pass `graph` to name other steps and explain more, and `onSelect`
 * to turn the steps around it into buttons.
 * @public
 */
interface StepInspectorProps {
  readonly source: DevtoolsSource;
  readonly step: string;
  readonly path?: readonly string[];
  readonly graph?: Manifest;
  readonly onSelect?: (selection: GraphSelection) => void;
  readonly renderValue?: RenderValue;
  readonly redact?: Redact;
  readonly theme?: DevtoolsTheme;
  readonly className?: string;
  readonly style?: CSSProperties;
}
/**
 * Where a step stands and why: its status, attempts, deadline and error, what went in and out,
 * what it needs and where it leads.
 * @public
 */
declare function StepInspector(props: StepInspectorProps): ReactElement;
//#endregion
//#region src/timeline/replay-window.d.ts
/**
 * A (typed-erased) run state as `replay` returns it.
 * @public
 */
type ReplayState = Snapshot<AnyWizardDefinition>['state'];
/**
 * The replay window: a base state and the root events since it (`latest` = the newest seq).
 * @public
 */
interface ReplayWindow {
  /** The state every replay starts from (its `seq` is the earliest scrubbable point). */
  readonly base: ReplayState;
  /** Root events with `seq > base.seq`, ascending. */
  readonly events: readonly RunEvent[];
  /** The latest seq (`events` last, else `base.seq`). */
  readonly latest: number;
}
/**
 * A live replay window over a run (`createReplayWindow`): subscribe to it, `attach()` it to
 * start following the run, read `window`.
 * @public
 */
interface ReplayWindowStore {
  readonly window: ReplayWindow;
  subscribe(listener: () => void): () => void;
  /** Seed from the run now and start following it; returns the teardown. */
  attach(): () => void;
}
/**
 * Create the replay window of a run: the base is the run's state when `attach()` runs (or
 * the initial state built from `options.context` when the log still starts at seq 1); root
 * events are appended from `observe()`; past `maxEvents` (default 5000) the oldest half is
 * folded into the base. `<Timeline>` creates one itself; `<Devtools>` owns one so the range
 * survives closing the panel.
 * @public
 */
declare function createReplayWindow(run: RunSource, options?: {
  readonly maxEvents?: number;
  readonly context?: unknown;
}): ReplayWindowStore;
//#endregion
//#region src/timeline/Timeline.d.ts
/**
 * `<Timeline>` props. Pass `context`, the input `wizard.create` received, to reach back to the
 * first event when the timeline mounts after the run started. `onScrub` receives the run as it
 * was, child runs included, ready for `collectStatuses`. It receives `null` when the timeline
 * follows the run. `maxEvents` limits how much history is kept.
 * @public
 */
interface TimelineProps {
  readonly source: RunSource;
  readonly context?: unknown;
  readonly onScrub?: (snapshot: SnapshotLike | null, seq: number) => void;
  readonly maxEvents?: number;
  /** A window from `createReplayWindow` that its owner has attached. */
  readonly store?: ReplayWindowStore;
  readonly redact?: Redact;
  readonly theme?: DevtoolsTheme;
  readonly className?: string;
  readonly style?: CSSProperties;
}
/**
 * The history of a run as one line, coloured by what the run was doing. Drag it or use the arrow
 * keys to go back, and replay it from the start. Nothing runs again: each state is rebuilt from
 * recorded events.
 * @public
 */
declare function Timeline(props: TimelineProps): ReactElement;
//#endregion
//#region src/status.d.ts
/**
 * Flatten a run snapshot (`getSnapshot()`: state + children, recursively) or a projected
 * `ClientState` (its `steps`, recursing into `child` slices that are projected states) into a
 * `StepStatusMap`, and report the key of the current view (the deepest cursor) and live
 * `childPaths` for the graph. Mapped children use `[owner, String(index)]`. Phases come
 * from the projected state when it has them. For a run snapshot pass `phaseOf` (see
 * `runPhaseReader`) to add them. Without it, only a retry and a waiting child are recognised.
 * @public
 */
declare function collectStatuses(state: SnapshotLike | ProjectedState, phaseOf?: (path: readonly string[], id: string) => StepPhase | undefined): {
  readonly statuses: StepStatusMap;
  readonly current: string | null;
  readonly childPaths: readonly (readonly string[])[];
};
/**
 * The phase reader for a live run: `explain(id).phase` on the run for root steps and on
 * the live child handle for nested ones (a child that is not live has no phase).
 * @public
 */
declare function runPhaseReader(run: RunSource): (path: readonly string[], id: string) => StepPhase | undefined;
/**
 * The live overlay of a source for one of its snapshots (`source.getSnapshot()`): statuses (with
 * phases) and the current view key — the run snapshot + `explain` for a run, the projected
 * state for a Mirror (a `select` projection that is not `ClientState`-shaped yields an empty map).
 * @public
 */
declare function overlayOf(source: DevtoolsSource, snapshot: unknown): {
  readonly statuses: StepStatusMap;
  readonly current: string | null;
  readonly childPaths: readonly (readonly string[])[];
};
//#endregion
export { type Density, Devtools, type DevtoolsFocus, type DevtoolsPane, type DevtoolsProps, type DevtoolsSource, type DevtoolsTheme, type DevtoolsView, type DockPosition, type EventFilter, type EventKind, EventLog, type EventLogProps, type GraphInput, type GraphSelection, type MirrorSource, type ProjectedState, type ProjectedStep, type Redact, type RenderValue, type ReplayState, type ReplayWindow, type ReplayWindowStore, type RunSource, type SnapshotLike, StepInspector, type StepInspectorProps, type StepPhase, type StepStatusInfo, type StepStatusMap, Timeline, type TimelineProps, type ValueOrigin, WizardGraph, type WizardGraphProps, collectStatuses, createReplayWindow, isProjectedState, isRunSource, overlayOf, runPhaseReader, stepKey };
//# sourceMappingURL=index.d.ts.map