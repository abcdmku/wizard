/**
 * Sets up Monaco in the browser, never during prerendering: the editor with TypeScript only, its
 * web workers and themes, and the declarations of `@openwizard/core` and `zod`, so hovers,
 * completions and errors are the real ones.
 */
import * as monaco from 'monaco-editor/editor/editor.api.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import 'monaco-editor/features/register.all.js'
import 'monaco-editor/languages/definitions/typescript/register.js'
import { monacoLibs } from 'virtual:monaco-libs'
import {
  getTypeScriptWorker,
  ModuleKind,
  ModuleResolutionKind,
  ScriptTarget,
  typescriptDefaults,
} from 'monaco-editor/languages/features/typescript/register.js'
import TsWorker from 'monaco-editor/languages/features/typescript/ts.worker.js?worker'
import { defineThemes } from './monaco-theme'

export type Monaco = typeof monaco
/** The editor, and the TypeScript worker that also compiles the files. */
export interface MonacoApi {
  readonly monaco: Monaco
  readonly getTypeScriptWorker: typeof typeScriptWorker
}
function configureTypeScript(): void {
  typescriptDefaults.setCompilerOptions({
    target: ScriptTarget.ESNext,
    module: ModuleKind.ESNext,
    moduleResolution: ModuleResolutionKind.NodeJs,
    lib: ['esnext', 'dom', 'dom.iterable'],
    strict: true,
    exactOptionalPropertyTypes: true,
    noUncheckedIndexedAccess: true,
    esModuleInterop: true,
    allowSyntheticDefaultImports: true,
    skipLibCheck: true,
    allowNonTsExtensions: true,
    isolatedModules: true,
    // Leads an error in the running code back to its line.
    sourceMap: true,
    types: [],
  })
  typescriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false,
  })
  typescriptDefaults.setEagerModelSync(true)
  typescriptDefaults.setExtraLibs(
    Object.entries(monacoLibs).map(([filePath, content]) => ({ filePath, content })),
  )
}

/** Monaco loads its TypeScript support after the first model, and refuses to answer until then. */
async function typeScriptWorker(): ReturnType<typeof getTypeScriptWorker> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    try {
      return await getTypeScriptWorker()
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
  }
  return getTypeScriptWorker()
}

let configured = false

/** Wires the workers, themes and TypeScript once per page. */
export function setupMonaco(): MonacoApi {
  if (!configured) {
    configured = true
    self.MonacoEnvironment = {
      getWorker: (_workerId: string, label: string) =>
        label === 'typescript' || label === 'javascript' ? new TsWorker() : new EditorWorker(),
    }
    defineThemes(monaco)
    configureTypeScript()
  }
  return { monaco, getTypeScriptWorker: typeScriptWorker }
}
