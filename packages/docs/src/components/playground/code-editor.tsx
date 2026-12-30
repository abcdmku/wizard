import type { editor, IDisposable } from 'monaco-editor/editor/editor.api.js'
import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../../theme/theme-provider'
import type { StopKind } from '../map/run-stops'
import type { StepSource } from '../map/step-source'
import type { MonacoApi } from './monaco-setup'
import { themeName } from './monaco-theme'
import type { PlaygroundFile } from './samples'
import { syncModels } from './use-playground'

/** The lines of one step, in the colour of its state. */
export interface Mark extends StepSource {
  readonly kind: StopKind
}

/** A place to take the reader to. A new object goes there again. */
export interface Destination {
  readonly file: string
  readonly line: number
  readonly column: number
}

interface CodeEditorProps {
  readonly files: readonly PlaygroundFile[]
  readonly activeFile: string
  readonly mark: Mark | null
  readonly destination: Destination | null
  readonly onChange: (name: string, content: string) => void
  /** The reader put the cursor on a line. */
  readonly onCursor: (file: string, line: number) => void
  readonly onReady: (api: MonacoApi) => void
  readonly onRun: () => void
  readonly fontSize: number
  readonly wrap: boolean
}

const OPTIONS: editor.IStandaloneEditorConstructionOptions = {
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  fontFamily: "'Geist Mono Variable', ui-monospace, Menlo, Consolas, monospace",
  fontLigatures: false,
  lineNumbersMinChars: 4,
  lineDecorationsWidth: 16,
  glyphMargin: false,
  folding: false,
  stickyScroll: { enabled: false },
  overviewRulerLanes: 0,
  overviewRulerBorder: false,
  hideCursorInOverviewRuler: true,
  renderLineHighlight: 'none',
  occurrencesHighlight: 'off',
  tabSize: 2,
  automaticLayout: true,
  bracketPairColorization: { enabled: false },
  scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
  padding: { top: 8, bottom: 16 },
  fixedOverflowWidgets: true,
  accessibilitySupport: 'auto',
}

/** Monaco only runs in a browser. The constant removes the import from the server bundle. */
const loadMonaco = async (): Promise<MonacoApi | null> =>
  import.meta.env.SSR ? null : (await import('./monaco-setup')).setupMonaco()

export function CodeEditor(props: CodeEditorProps) {
  const { files, activeFile, mark, destination, fontSize, wrap } = props
  const { resolvedTheme } = useTheme()
  const host = useRef<HTMLDivElement>(null)
  const [loaded, setLoaded] = useState<{
    readonly api: MonacoApi
    readonly view: editor.IStandaloneCodeEditor
    readonly marks: editor.IEditorDecorationsCollection
  } | null>(null)
  // Monaco keeps the callbacks it gets at the start, so they read the latest props from here.
  const latest = useRef(props)
  latest.current = props

  useEffect(() => {
    let isGone = false
    const cleanup: IDisposable[] = []
    void loadMonaco().then((api) => {
      if (!api || !host.current || isGone) return
      const { monaco } = api
      const view = monaco.editor.create(host.current, { ...OPTIONS, model: null })
      const nameOf = () => view.getModel()?.uri.path.slice(1) ?? ''
      cleanup.push(
        view,
        view.onDidChangeModelContent(() => {
          const name = nameOf()
          const value = view.getValue()
          const file = latest.current.files.find((file) => file.name === name)
          if (file && file.content !== value) latest.current.onChange(name, value)
        }),
        view.onDidChangeCursorPosition(({ position, reason }) => {
          if (reason === monaco.editor.CursorChangeReason.Explicit)
            latest.current.onCursor(nameOf(), position.lineNumber)
        }),
      )
      view.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => latest.current.onRun())
      setLoaded({ api, view, marks: view.createDecorationsCollection() })
      latest.current.onReady(api)
    })
    return () => {
      isGone = true
      for (const item of cleanup) item.dispose()
    }
  }, [])

  useEffect(() => {
    if (!loaded) return
    const { api, view } = loaded
    syncModels(api, files)
    const model = api.monaco.editor.getModel(api.monaco.Uri.parse(`file:///${activeFile}`))
    if (model && view.getModel() !== model) view.setModel(model)
  }, [loaded, files, activeFile])

  useEffect(() => {
    loaded?.api.monaco.editor.setTheme(themeName(resolvedTheme))
  }, [loaded, resolvedTheme])

  useEffect(() => {
    loaded?.view.updateOptions({
      fontSize,
      lineHeight: Math.round(fontSize * 1.62),
      wordWrap: wrap ? 'on' : 'off',
    })
  }, [loaded, fontSize, wrap])

  const isHere = mark?.file === activeFile
  const { firstLine = 0, lastLine = 0, kind = 'idle' } = isHere ? mark : {}
  useEffect(() => {
    if (!loaded) return
    const { view, marks } = loaded
    if (firstLine === 0) {
      marks.clear()
      return
    }
    const range = {
      startLineNumber: firstLine,
      startColumn: 1,
      endLineNumber: lastLine,
      endColumn: 1,
    }
    marks.set([
      {
        range,
        options: {
          isWholeLine: true,
          className: `play-mark play-mark-${kind}`,
          linesDecorationsClassName: `play-mark-edge play-mark-${kind}`,
        },
      },
    ])
    view.revealLinesInCenterIfOutsideViewport(firstLine, lastLine)
  }, [loaded, firstLine, lastLine, kind])

  useEffect(() => {
    if (!loaded || !destination || destination.file !== activeFile) return
    const { view } = loaded
    view.setPosition({ lineNumber: destination.line, column: destination.column })
    view.revealLineInCenter(destination.line)
    view.focus()
  }, [loaded, destination, activeFile])

  return (
    <div className="play-code-host">
      {!loaded && (
        <pre
          className="play-code-plain"
          aria-hidden="true"
          style={{ fontSize, lineHeight: `${Math.round(fontSize * 1.62)}px` }}
        >
          {files.find((file) => file.name === activeFile)?.content}
        </pre>
      )}
      <div ref={host} className="play-code-monaco" />
    </div>
  )
}
