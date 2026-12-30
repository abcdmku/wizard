import { AnyWizardDefinition, Boundary, RunEvent, RunEventType, StepKind } from "@openwizard/core";
//#region src/authoring/types/primitives.d.ts
/**
 * A JSON value (`meta` and other data that must survive `JSON.stringify` unchanged).
 * @public
 */
type JsonValue = string | number | boolean | null | readonly JsonValue[] | {
  readonly [key: string]: JsonValue;
};
//#endregion
//#region src/authoring/compile/index.d.ts
/**
 * A static-analysis warning about a wizard (advisory; never thrown).
 * @public
 */
interface ManifestWarning {
  readonly code: 'UNREACHABLE' | 'NAV_CYCLE' | 'EXCLUSIVE_JOIN' | 'SKIPPED_NEED' | 'MULTIPLE_SINKS' | 'NO_SINKS';
  readonly message: string;
  /** Step the warning is about. */
  readonly step?: string;
  /** Run path of the wizard the step belongs to (`[]` = root). */
  readonly path: readonly string[];
}
//#endregion
//#region src/inspect/types.d.ts
/**
 * A JSON Schema document (draft 2020-12), as produced by a Standard JSON Schema vendor.
 * @public
 */
type JSONSchema = Readonly<Record<string, unknown>>;
/**
 * Retry facts of a runnable step (the step's own policy, else the wizard's default).
 * `when: true` marks a retry predicate (a function, so not part of the manifest).
 * @public
 */
interface GraphRetry {
  readonly retries: number;
  readonly backoff?: number | 'exponential';
  readonly baseMs?: number;
  readonly factor?: number;
  readonly maxBackoffMs?: number;
  readonly jitter?: number;
  readonly when?: true;
}
/** A named pull dependency. Optional needs activate a consumer without propagating skips. @public */
interface GraphNeed {
  readonly kind: 'all' | 'any' | 'optional';
  readonly steps: readonly string[];
}
/** Map execution facts. Item selectors and key functions remain hooks. @public */
interface GraphEach {
  /** Maximum simultaneous items. Absent means unbounded. */
  readonly concurrency?: number;
  readonly keyed?: true;
}
/**
 * One step of the graph. `path` is the run path of the wizard the step belongs to
 * (`[]` = root, `['fulfil']` = inside the child of step `fulfil`), so ids never collide across
 * nesting levels.
 * @public
 */
interface ManifestStep {
  readonly id: string;
  readonly kind: StepKind;
  readonly label?: string;
  readonly description?: string;
  readonly meta?: Readonly<Record<string, JsonValue>>;
  readonly path: readonly string[];
  /**
   * Hooks the step defines, by their AUTHORING names (`enter`, `run`, `when`, `mapError`,
   * `on:payment.captured`, `waitFor:payment.captured`, a child step's `context` / `deps` / `output`
   * mappers, or a runnable step's `idempotencyKey` function).
   */
  readonly hooks: readonly string[];
  /**
   * Named output dependencies. Their `needs` edges gate this step. They also activate it,
   * unless a `route` edge points here: then only the routing step does.
   */
  readonly needs?: Readonly<Record<string, GraphNeed>>;
  /** One run or child per snapshotted item, with outputs in item order. */
  readonly each?: GraphEach;
  /** Durable delay in milliseconds, or a hook evaluated when the step starts. */
  readonly sleep?: number | 'dynamic';
  /** Alternate target after retries are exhausted; the happy path can still be a sink. */
  readonly fallback?: string;
  /** Run timeout or event timeout, in ms. */
  readonly timeout?: number;
  /** Successors are chosen at runtime by a `next` function. */
  readonly dynamicNext?: true;
  /** Declared targets of a dynamic `next` (also listed as `route` edges). */
  readonly targets?: readonly string[];
  /** The step is an entry point of its wizard. */
  readonly start?: true;
  /** JSON Schema of the draft a view accepts (input side of its `input` boundary). */
  readonly input?: JSONSchema;
  /** JSON Schema of the step's output (view `input`, `output` boundary or run adapter). */
  readonly output?: JSONSchema;
  /** Events an event-driven step waits for (`waitFor` keys). */
  readonly waitsFor?: readonly string[];
  /** A sink: no normal static successor and no consumers pulling its output. */
  readonly completes?: true;
  /** The step declares `compensate` (undone in reverse order when the run compensates). */
  readonly compensable?: true;
  /** The step can re-run with the same idempotency key after an interruption. */
  readonly idempotent?: true;
  readonly retry?: GraphRetry;
  /** The child wizard's header. Its nodes carry `path: [...path, id]`. */
  readonly child?: {
    readonly name: string;
    readonly version: number;
    readonly description?: string;
    readonly schemas?: Manifest['schemas'];
    readonly policies?: Manifest['policies'];
    readonly hooks?: readonly string[];
  };
}
/**
 * A static edge between two steps of the same wizard (`path`). `start` edges have no `from`;
 * `route` edges are the declared targets of a dynamic `next`.
 * @public
 */
interface ManifestEdge {
  readonly from: string | null;
  readonly to: string;
  readonly kind: 'next' | 'route' | 'needs' | 'fallback' | 'timeout' | 'start';
  /** The named dependency carried by a `needs` edge. */
  readonly alias?: string;
  /** Skip and gating rule for a `needs` edge. */
  readonly mode?: GraphNeed['kind'];
  readonly path: readonly string[];
}
/**
 * The wizard manifest: identity, prose, JSON Schemas, nodes and edges (recursively for child
 * wizards) and analysis warnings.
 * @public
 */
interface Manifest {
  readonly name: string;
  readonly version: number;
  readonly description?: string;
  readonly meta?: Readonly<Record<string, JsonValue>>;
  /** Effective scheduling, failure and event policies. Missing concurrency means unbounded. */
  readonly policies?: {
    readonly autoRun: 'ready' | 'manual';
    readonly onFailure: 'halt' | 'compensate';
    readonly concurrency?: number;
    readonly unmatchedEvents: {
      readonly buffer: boolean;
      readonly ttlMs: number;
    };
  };
  /** Wizard-level hook names (`output`, `on:event`, `correlate:event`). */
  readonly hooks?: readonly string[];
  /**
   * A structure and schema drift signal, not a behaviour hash: 16 hex chars over step ids,
   * kinds, edges, waited events, child identities and the JSON Schemas. Declaration order and
   * prose (`label`, `description`, `meta`, schema annotations such as `.describe()`) never change
   * it; neither do hook bodies (`run`, `when`, `compensate`, handlers), retry or timeouts. Compare
   * it with the fingerprint a snapshot was saved under to spot a definition that drifted.
   */
  readonly fingerprint: string;
  readonly schemas: {
    readonly context?: JSONSchema;
    readonly events: Readonly<Record<string, JSONSchema | undefined>>;
  };
  readonly nodes: readonly ManifestStep[];
  readonly edges: readonly ManifestEdge[];
  readonly warnings: readonly ManifestWarning[];
}
//#endregion
//#region src/inspect/around.d.ts
/** The steps on either side of one step. A step inside a loop is on both. @public */
interface StepsAround {
  /** Steps that can run earlier on a path to this one, and the child steps that own it. */
  readonly before: ReadonlySet<ManifestStep>;
  /** Steps that can run later on a path from this one, including the wizard it runs. */
  readonly after: ReadonlySet<ManifestStep>;
}
/**
 * Find every step that can lead to `step` and every step that can follow it. The answer covers
 * declared routes, so a hook may still rule some of them out at run time.
 * @public
 */
declare function stepsAround(graph: Manifest, step: ManifestStep): StepsAround;
//#endregion
//#region src/inspect/graph.d.ts
/**
 * Describe a wizard (compiles it if needed; throws `DEFINITION_INVALID` for a broken wizard).
 * Warnings include unreachable steps, blocked joins, a timeout or fallback target that needs the
 * step that starts it, navigation cycles and ambiguous sinks.
 * @public
 */
declare function inspect(wizard: AnyWizardDefinition): Manifest;
//#endregion
//#region src/inspect/json-schema.d.ts
/**
 * JSON Schema (draft 2020-12) of one side of a boundary: `'input'` is what callers send (a
 * view draft, an event payload, the initial context), `'output'` what hooks see after parsing.
 * `undefined` when the vendor has no Standard JSON Schema converter (Zod 4 and ArkType have one;
 * checkers and Valibot do not) or cannot represent that side (a Zod `.transform()` output).
 * @public
 */
declare function toJSONSchema(schema: Boundary<unknown, unknown>, side: 'input' | 'output'): JSONSchema | undefined;
//#endregion
//#region src/inspect/map.d.ts
/** Spacing and direction of a flow map. @public */
interface FlowMapOptions {
  /** Distance between two stops along the line, in pixels. Defaults to 64. */
  readonly row?: number;
  /** Distance between two parallel lines, in pixels. Defaults to 28. */
  readonly lane?: number;
  /** `down` leaves room for a label beside every stop. `across` suits a wide, short map. */
  readonly direction?: 'down' | 'across';
  /** Run paths of child wizards to draw as a single stop, such as `[['shipping']]`. */
  readonly collapsed?: readonly (readonly string[])[];
}
/** A step and the position of its stop. @public */
interface FlowMapStop {
  readonly step: ManifestStep;
  /** The step's label, or its id written as words. */
  readonly title: string;
  /** Short facts such as `Waits for order.paid`, `Retries 3 times` or `May skip`. */
  readonly notes: readonly string[];
  /** Steps of the child wizard that `collapsed` leaves out. */
  readonly hidden?: number;
  readonly row: number;
  readonly lane: number;
  readonly x: number;
  readonly y: number;
}
/** A line between two stops of the same wizard. @public */
interface FlowMapTrack {
  readonly path: readonly string[];
  readonly from: string;
  readonly to: string;
  /** Taken only when a hook, a timeout or a failure selects it. */
  readonly choice?: true;
  /** Returns to an earlier step. */
  readonly loop?: true;
  /** SVG path data. */
  readonly d: string;
}
/** The rows a child wizard takes up, below the step that runs it. @public */
interface FlowMapChild {
  readonly path: readonly string[];
  readonly name: string;
  readonly firstRow: number;
  readonly lastRow: number;
  readonly lane: number;
}
/** Stops, lines and child wizards of a flow map, measured from its top left corner. @public */
interface FlowMap {
  readonly stops: readonly FlowMapStop[];
  readonly tracks: readonly FlowMapTrack[];
  readonly children: readonly FlowMapChild[];
  /** Number of parallel lines at the widest point. */
  readonly lanes: number;
  readonly width: number;
  readonly height: number;
}
/**
 * Lay out a manifest as a flow map. Steps read from the first to the last, a branch finishes
 * before the next one begins, and the main path stays in the first lane. A dependency that a
 * longer route already implies is not drawn; read it from `step.needs`.
 * @public
 */
declare function toFlowMap(graph: Manifest, options?: FlowMapOptions): FlowMap;
//#endregion
//#region src/inspect/markdown.d.ts
/**
 * Render a manifest as a Markdown page: a picture, how to call the wizard, its forms and events,
 * its warnings, and a fold with the facts of every step. Rendering is deterministic and never
 * calls hooks.
 *
 * The picture is a Mermaid diagram. Pass `image`, the path of a file written from `toSVG`, to show
 * that instead.
 * @public
 */
declare function toMarkdown(graph: Manifest, options?: {
  readonly image?: string;
}): string;
//#endregion
//#region src/inspect/mermaid.d.ts
/**
 * Draw a Mermaid flowchart from `inspect(wizard)`, for a Markdown host that shows no images.
 * A blue step starts the run and a black one can be its result. Solid arrows show progression and
 * dependencies, dashed arrows show choices, recovery and child calls. A shared event loop lists its
 * targets once. `toSVG` draws the same wizard as a map with a label beside every step.
 * @public
 */
declare function toMermaid(graph: Manifest): string;
//#endregion
//#region src/inspect/svg.d.ts
/** What `toSVG` draws. Every option has a default that suits a pull request. @public */
interface SVGOptions {
  /** `auto` follows the reader's system. Defaults to `auto`. */
  readonly theme?: 'auto' | 'light' | 'dark';
  /** Width of the picture in pixels, at least 360. The height follows from it. Defaults to 800. */
  readonly width?: number;
  /** Show the wizard's name and description above the map. Defaults to `true`. */
  readonly heading?: boolean;
  /** Show each step's description. Without them the rows are closer together. Defaults to `true`. */
  readonly descriptions?: boolean;
  /** Run paths of child wizards to draw as a single stop, such as `[['shipping']]`. */
  readonly collapsed?: FlowMapOptions['collapsed'];
}
/**
 * Draw a manifest as a standalone SVG. A solid line always runs. A dashed line runs only when a
 * hook, a timeout or a failure selects it. A filled stop can be the result of the run.
 * @public
 */
declare function toSVG(graph: Manifest, options?: SVGOptions): string;
//#endregion
//#region src/inspect/trace.d.ts
/**
 * One event of a trace, ready to print: `at` is formatted (see `traceLine`), `step` / `event`
 * are the step and external event it is about (`''` when none), `text` is a plain-English
 * sentence and `detail` the remaining body fields as `key=value`.
 * @public
 */
interface TraceLine {
  readonly seq: number;
  readonly at: string;
  readonly path: readonly string[];
  readonly type: RunEventType;
  readonly step: string;
  readonly event: string;
  readonly text: string;
  readonly detail: string;
}
/**
 * Describe one event. `at` is `+250ms` / `+1.250s` relative to `origin` when given, else
 * `12:34:56.789` for a wall clock or `1234ms` for a virtual (test scheduler) clock.
 * @public
 */
declare function traceLine(event: RunEvent, origin?: number): TraceLine;
/**
 * A readable trace, one line per event: time relative to the first event, `[child/path]` for
 * events of child runs, and a sentence (`charge attempt 2 failed: PSP down, will retry`).
 * Machine bookkeeping (timers, navigation phases, `run.status`, …) is left out unless
 * `all: true`.
 * @public
 */
declare function formatTrace(events: readonly RunEvent[], options?: {
  readonly all?: boolean;
}): string;
//#endregion
export { type FlowMap, type FlowMapChild, type FlowMapOptions, type FlowMapStop, type FlowMapTrack, type GraphEach, type GraphNeed, type GraphRetry, type JSONSchema, type Manifest, type ManifestEdge, type ManifestStep, type ManifestWarning, type SVGOptions, type StepsAround, type TraceLine, formatTrace, inspect, stepsAround, toFlowMap, toJSONSchema, toMarkdown, toMermaid, toSVG, traceLine };
//# sourceMappingURL=inspect.d.ts.map