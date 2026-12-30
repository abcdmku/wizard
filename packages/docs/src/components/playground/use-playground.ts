/** The editor's files and the runner of the selected example. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Answer } from './answers'
import type { MonacoApi } from './monaco-setup'
import { createRunner, IDLE, type PlaygroundRunner } from './runner'
import { ENTRY, type PlaygroundFile, type PlaygroundSample } from './samples'

/** Long enough that a half-typed word is not reported as a mistake. */
const CHECK_AFTER_MS = 800

/** Make the editor hold exactly these files, because the compiler reads them from there. */
export function syncModels({ monaco }: MonacoApi, files: readonly PlaygroundFile[]): void {
  const uris = new Set(files.map((file) => `file:///${file.name}`))
  for (const model of monaco.editor.getModels())
    if (!uris.has(model.uri.toString())) model.dispose()
  for (const file of files) {
    const uri = monaco.Uri.parse(`file:///${file.name}`)
    const model = monaco.editor.getModel(uri)
    if (!model) monaco.editor.createModel(file.content, 'typescript', uri)
    else if (model.getValue() !== file.content) model.setValue(file.content)
  }
}

export function usePlayground(initial: PlaygroundSample, autoRun: boolean) {
  const [sample, setSample] = useState(initial)
  const [files, setFiles] = useState<readonly PlaygroundFile[]>(initial.files)
  const [isEdited, setEdited] = useState(false)
  const [api, setApi] = useState<MonacoApi | null>(null)
  const [snapshot, setSnapshot] = useState(IDLE)
  const runner = useRef<PlaygroundRunner | null>(null)
  const startsAlone = useRef(autoRun)
  startsAlone.current = autoRun

  const run = useCallback(() => {
    if (!api) return
    syncModels(api, files)
    setEdited(false)
    void runner.current?.run(
      files.map((file) => file.name),
      api,
    )
  }, [api, files])

  // One runner per example. A slow compile belongs to a runner that nobody listens to any more.
  useEffect(() => {
    if (!api) return
    const created = createRunner()
    runner.current = created
    created.subscribe(() => setSnapshot(created.getSnapshot()))
    syncModels(api, sample.files)
    const names = sample.files.map((file) => file.name)
    if (startsAlone.current) void created.run(names, api)
    else void created.check(names, ENTRY, api)
    return () => {
      created.dispose()
      runner.current = null
    }
  }, [api, sample])

  useEffect(() => {
    if (!api || !isEdited) return
    const timer = setTimeout(() => {
      syncModels(api, files)
      void runner.current?.check(
        files.map((file) => file.name),
        ENTRY,
        api,
      )
    }, CHECK_AFTER_MS)
    return () => clearTimeout(timer)
  }, [api, files, isEdited])

  const loadSample = useCallback((next: PlaygroundSample) => {
    setSample(next)
    setFiles(next.files)
    setEdited(false)
    setSnapshot(IDLE)
  }, [])

  const updateFile = useCallback((name: string, content: string) => {
    setEdited(true)
    setFiles((current) => current.map((file) => (file.name === name ? { name, content } : file)))
  }, [])

  const answer = useCallback(
    (moment: number, given: Answer) => void runner.current?.answer(moment, given),
    [],
  )

  return { sample, files, isEdited, api, setApi, snapshot, run, answer, loadSample, updateFile }
}
