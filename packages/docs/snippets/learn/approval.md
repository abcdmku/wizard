# approval

```mermaid
---
config:
  theme: base
  themeVariables: {fontFamily: "Geist, system-ui, sans-serif", fontSize: 14px, lineColor: "#a1a1aa", edgeLabelBackground: "#ffffff"}
  flowchart: {curve: monotoneY, nodeSpacing: 32, rankSpacing: 44, padding: 16}
---
flowchart TD
  accTitle: approval
  n_decision("Decision"):::entry
  n_close("Close"):::finish
  n_decision -.->|"timeout 2d"| n_close
  n_decision --> n_close
  classDef default fill:#fff,stroke:#a1a1aa,color:#18181b,rx:8px,ry:8px,font-weight:500
  classDef entry fill:#fff,stroke:#18181b,color:#18181b
  classDef finish fill:#27272a,stroke:#27272a,color:#fff
  linkStyle default stroke:#a1a1aa,stroke-width:1.5px
```

| Step | What happens |
| --- | --- |
| `decision` | Waits for approved, times out after 2d |
| `close` | Close |

## How to call it

Pass context to `wizard.create`, then `await run.start()`.

### Events

Check `ok` after `await run.send(event, payload)`.

| Event | Goes to | Payload |
| --- | --- | --- |
| `approved` | `decision` | `{ by: string }` |

<details>
<summary>Steps, data and policies</summary>

- Version 1, fingerprint `6356d117a7bd27e5`
- Result: the output of `close`
- Policies: `autoRun` ready, `concurrency` unlimited, `onFailure` halt
- Early events: kept for 5m

| Step | Starts when | Hooks | Limits and data |
| --- | --- | --- | --- |
| `decision` | The run starts |  | Times out after 2d |
| `close` | When `decision` times out after 2d<br>`decision` finishes or is skipped | `run` | `needs.by` is `decision` or `undefined` |

</details>