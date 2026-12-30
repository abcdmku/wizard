import { dirname, resolve } from 'node:path'
import ts from 'typescript'

// Check the exact snippets a reviewer can copy, with imports relative to the definition.
// Virtual sibling modules keep CI read-only, even when a definition is in a nested package.
export function checkExamples(flows, pages) {
  const files = new Map()
  for (const { slug, source } of flows) {
    const page = slug + '.md'
    const code = pages.get(page)?.match(/^```ts\n([\s\S]*?)\n```$/m)?.[1]
    if (!code) throw new Error(`Missing TypeScript example in ${page}`)
    files.set(resolve(dirname(source), `.${slug}.guide.ts`), { page, code })
  }
  const root = resolve(import.meta.dirname, '../..')
  const config = ts.readConfigFile(resolve(root, 'tsconfig.json'), ts.sys.readFile)
  const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, root)
  const host = ts.createCompilerHost(options)
  const read = host.readFile
  host.readFile = (path) => files.get(resolve(path))?.code ?? read(path)
  const program = ts.createProgram([...files.keys()], options, host)
  const errors = []
  for (const [path, { page }] of files) {
    const file = program.getSourceFile(path)
    if (!file) throw new Error(`Unable to typecheck ${page}`)
    for (const error of [
      ...program.getSyntacticDiagnostics(file),
      ...program.getSemanticDiagnostics(file),
    ]) {
      errors.push(
        `${page} line ${file.getLineAndCharacterOfPosition(error.start).line + 1} in snippet: ${ts.flattenDiagnosticMessageText(error.messageText, ' ')}`,
      )
    }
  }
  if (errors.length) throw new Error(errors.join('\n'))
}
