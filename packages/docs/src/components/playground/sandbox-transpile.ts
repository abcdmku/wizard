/**
 * Compile the editor's files with the TypeScript that powers the editor, Monaco's language worker,
 * and collect what it reports.
 */
import type { MonacoApi } from './monaco-setup'

export interface Problem {
  /** Missing if the error did not come from one of the files. */
  readonly place?: { readonly file: string; readonly line: number; readonly column: number }
  readonly message: string
  /** Code with a type error still runs. Code with a syntax error cannot. */
  readonly kind: 'syntax' | 'type' | 'thrown'
}

export interface CompiledFile {
  readonly code: string
  readonly map: string
}

interface TranspileResult {
  readonly modules: ReadonlyMap<string, CompiledFile>
  readonly problems: readonly Problem[]
}

interface MessageChain {
  readonly messageText: string
  readonly next?: readonly MessageChain[]
}

function flatten(text: string | MessageChain): string {
  if (typeof text === 'string') return text
  return [text.messageText, ...(text.next ?? []).map(flatten)].join('\n')
}

const ERROR = 1

/** Core puts its advice into the name of a missing property, such as `"step 'a' needs a run"`. */
const advice = (message: string) =>
  message.match(/^(?:Type .* )?[Pp]roperty '"(.+?)"' is missing/)?.[1] ?? message

export async function transpileFiles(
  { monaco, getTypeScriptWorker }: MonacoApi,
  fileNames: readonly string[],
): Promise<TranspileResult> {
  const uris = fileNames.map((name) => monaco.Uri.parse(`file:///${name}`))
  const client = await (await getTypeScriptWorker())(...uris)
  const files = await Promise.all(
    uris.map(async (uri, index) => {
      const name = fileNames[index] ?? ''
      const model = monaco.editor.getModel(uri)
      const key = uri.toString()
      const [emit, syntactic, semantic] = await Promise.all([
        client.getEmitOutput(key),
        client.getSyntacticDiagnostics(key),
        client.getSemanticDiagnostics(key),
      ])
      const output = (extension: string) =>
        emit.outputFiles.find((file) => file.name.endsWith(extension))?.text ?? ''
      const problems = [
        ...syntactic.map((diagnostic) => ({ diagnostic, kind: 'syntax' as const })),
        ...semantic.map((diagnostic) => ({ diagnostic, kind: 'type' as const })),
      ]
        .filter(({ diagnostic }) => diagnostic.category === ERROR)
        .map(({ diagnostic, kind }): Problem => {
          const position = model?.getPositionAt(diagnostic.start ?? 0)
          return {
            place: {
              file: name,
              line: position?.lineNumber ?? 1,
              column: position?.column ?? 1,
            },
            message: advice(flatten(diagnostic.messageText)),
            kind,
          }
        })
      // The browser would look for the source map next to the blob, where nothing is.
      const code = output('.js').replace(/^\/\/# sourceMappingURL=.*$/m, '')
      return { name, compiled: { code, map: output('.js.map') }, problems }
    }),
  )
  return {
    modules: new Map(files.map(({ name, compiled }) => [name, compiled])),
    problems: files.flatMap(({ problems }) => problems),
  }
}
