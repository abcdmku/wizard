# Example 10: devtools

Drive a run and watch it in the OpenWizard devtools.

```sh
pnpm --filter example-10-devtools dev
pnpm --filter example-10-devtools check
```

**Fulfil an order** has everything that makes a run hard to read: work side by side, retries, a branch, a wait with a deadline and a child wizard. The bank and the label printer fail their first call. The order is large, so the run waits until you approve it. Take the printer offline before you do, and the run halts inside the child wizard. **Retry** in the header of the panel belongs to the page.

**Load a batch** is a shorter flow with a review.

Try these on a finished run:

- Drag the timeline, or press an event, to see the run as it was at that moment.
- Select a step on the map. The steps it is not connected to fade.
- Fold the child wizard with the arrow beside its name.
- Open the **View** menu and dock the panel to the right.

The options on the page are props of `<Devtools>`. The code beside them changes as you switch them.

| File | Contents |
|---|---|
| `src/order.ts` | The order, its child wizard and their fake services |
| `src/pipeline.ts`, `src/wizard.ts` | The batch |
| `src/scenarios.ts` | What the page can do at each point of a run |
| `src/options.ts`, `src/Playground.tsx` | The options and the code they stand for |
| `src/App.tsx` | The page, with `<Devtools source={run} context={context} />` |

`context` is the input the run was created with. The panel needs it to reach the first event when it mounts after the run started.
