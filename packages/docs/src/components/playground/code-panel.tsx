import { CodeEditor, type Destination, type Mark } from './code-editor'
import type { MonacoApi } from './monaco-setup'
import type { PlaygroundFile } from './samples'
import type { Problem } from './sandbox-transpile'

interface CodePanelProps {
  readonly files: readonly PlaygroundFile[]
  readonly activeFile: string
  readonly mark: Mark | null
  readonly destination: Destination | null
  readonly problems: readonly Problem[]
  readonly isEdited: boolean
  readonly onOpenFile: (name: string) => void
  readonly onGoTo: (destination: Destination) => void
  readonly onCursor: (file: string, line: number) => void
  readonly onChange: (name: string, content: string) => void
  readonly onReady: (api: MonacoApi) => void
  readonly onRun: () => void
  readonly onShowRun: () => void
  readonly fontSize: number
  readonly wrap: boolean
}

const ORDER = ['syntax', 'thrown', 'type'] as const

const HEADING: Readonly<Record<Problem['kind'], string>> = {
  syntax: 'This cannot run yet',
  thrown: 'This threw an error',
  type: 'The types do not fit',
}

function Problems({
  problems,
  onGoTo,
}: {
  readonly problems: readonly Problem[]
  readonly onGoTo: (destination: Destination) => void
}) {
  const worst = ORDER.find((kind) => problems.some((problem) => problem.kind === kind))
  if (!worst) return null
  const sorted = [...problems].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
  return (
    <div className="play-problems" role="alert">
      <h2>{HEADING[worst]}</h2>
      <ul>
        {sorted.map(({ place, message }) => (
          <li key={JSON.stringify([place, message])}>
            {place ? (
              <button type="button" onClick={() => onGoTo({ ...place })}>
                <strong>
                  Line {place.line} of {place.file}
                </strong>
                <span>{message}</span>
              </button>
            ) : (
              <span>{message}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function CodePanel(props: CodePanelProps) {
  const { files, activeFile, problems, isEdited } = props
  return (
    <section className="play-code-panel" aria-label="The code">
      <div className="play-code-bar">
        {files.map(({ name }) => (
          <button
            key={name}
            type="button"
            className="play-code-file"
            aria-pressed={name === activeFile}
            onClick={() => props.onOpenFile(name)}
          >
            {name}
          </button>
        ))}
        {isEdited && (
          <button type="button" className="button play-code-run" onClick={props.onRun}>
            Run your changes
          </button>
        )}
      </div>
      <CodeEditor {...props} />
      <Problems problems={problems} onGoTo={props.onGoTo} />
      <button type="button" className="button play-code-back" onClick={props.onShowRun}>
        Show the map
      </button>
    </section>
  )
}
