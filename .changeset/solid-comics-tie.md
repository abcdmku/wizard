---
'@openwizard/core': minor
---

`toSVG(inspect(wizard))` draws a wizard as a map in one SVG file: a line with a stop for every
step, its name, purpose, event, retries and deadline beside it. A solid line always runs and a
dashed one runs only when something selects it. `toFlowMap` returns the same geometry, so you can
draw the map yourself. Both can fold child wizards with `collapsed`, and `toSVG` takes a theme, a
width and switches for the heading and the descriptions. `stepsAround` lists the steps that can lead
to a step and those that can follow it, to light up one path through a large flow.

`toMarkdown` is a shorter page. It opens with the picture and how to call the wizard, lists forms
and events next to the calls that use them, and keeps step rules, policies and schemas in one fold.
Pass `{ image: './order.svg' }` to show a picture in place of the Mermaid diagram. Regenerate saved
pages.

`toMermaid` has new colours, one rounded shape and a single loop for fully connected event waits.

`inspect` now includes wizard policies, hook names, idempotency and child schemas. The wording of
exclusive-join and skipped-need warnings has changed. Structural fingerprints are unchanged. Large
graphs no longer use the call stack.
