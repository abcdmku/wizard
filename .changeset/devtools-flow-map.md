---
'@openwizard/devtools': minor
---

The panel now answers one question first: where is the run, and why is it stuck? A slim header says
it in a sentence. Below it are the timeline, the flow map, the step that holds the run and the
events, without tabs. The closed panel is a small button with the same sentence.

- The timeline shows what the run was doing at each event. Drag it, use the arrow keys, press an
  event or replay the run, and the sentence, map and step details show the run as it was. Child runs
  and mapped items are rebuilt too. They were empty before.
- `WizardGraph` draws the flow map from `toFlowMap`, with a bar for the time each step was at work.
  Select a step to fade the ones it is not connected to, fold child wizards, find a step, follow the
  run, or move with the keyboard. It scrolls and has no pan, zoom or minimap.
- The step pane explains why a step has not started or was skipped, also over a mirror. It shows the
  outputs a step received and links to the steps around it.
- Events are sentences. Filter them by text, step or kind, and copy a line or the whole trace.
- Readers can dock the panel to the bottom, left or right, fill the window, and resize, reorder or
  hide the panes. `localStorage` remembers it.
- Nothing moves up or down while a run changes state.

New props of `Devtools`:

| Prop | Use |
|---|---|
| `view`, `defaultView`, `onViewChange` | Hold a setting, set where it starts, or hear about changes. `DevtoolsView` lists all settings |
| `storageKey` | Choose where the settings are remembered, or pass `false` |
| `actions` | Add buttons of your app, such as Retry |
| `renderValue` | Draw inputs and outputs yourself |
| `redact` | Hide values everywhere in the panel, also in sentences and copied text |

`@xyflow/react` and `elkjs` are no longer dependencies. With them, the package was about 400 kB
(brotli). It is now 22 kB.

Removed:

| Removed | Use instead |
|---|---|
| `buildGraphModel`, `GraphModel`, `ModelNode`, `ModelNodeKind`, `ModelEdge`, `ModelEdgeKind` | `toFlowMap(inspect(wizard))` from `@openwizard/core/inspect` returns the stops and lines to draw |
| `layoutGraph`, `LayoutResult`, `Placement`, `Placements` | The same `toFlowMap` result. Each stop has `x` and `y`, and each line has SVG path data |
| `bundledElk`, `LayoutEngine` | Nothing. The map needs no layout engine |
| `layoutEngine` and `minimap` props of `WizardGraph` | Nothing. Remove them |
| `defaultOpen`, `position`, `defaultSize` and `theme` props of `Devtools` | `defaultView={{ open, position, height, width, theme }}`, or `view` to hold them |
| A string or function as `filter` of `EventLog`, and its `all` prop | `filter={{ text, step, kind }}`. `kind: 'raw'` shows every event |

Changed:

- `Timeline` calls `onScrub(snapshot, seq)` with a snapshot instead of a state, so it includes child
  runs. Pass it to `collectStatuses(snapshot)`, or read `snapshot.state`.
- `StepStatusInfo` can have a `note`, the words beside a stop, and `enteredAt` and `endedAt`, which
  draw its bar. `collectStatuses` sets them. A mapped item now has a `phase`.
- Class names and `--owd-*` variables in `style.css` are new.
