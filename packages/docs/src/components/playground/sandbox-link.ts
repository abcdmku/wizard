/**
 * Run the compiled playground files as real ES modules in the page. Every file becomes a `blob:`
 * module whose relative imports point at the other files' blob URLs. Imports of packages such as
 * `@openwizard/core` point at small generated modules that re-export the page's own copy.
 */

export type HostModules = Readonly<Record<string, Readonly<Record<string, unknown>>>>

/** An error the reader's code threw, and where in the emitted JavaScript it came from. */
export class SandboxError extends Error {
  readonly file: string | undefined
  readonly line: number
  readonly column: number

  constructor(thrown: unknown, urls: ReadonlyMap<string, string>) {
    super(thrown instanceof Error ? thrown.message : String(thrown))
    this.name = thrown instanceof Error ? thrown.name : 'Error'
    const files = new Map([...urls].map(([file, url]) => [url, file]))
    const stack = thrown instanceof Error ? (thrown.stack ?? '') : ''
    const frame = [...stack.matchAll(/(blob:[^\s()]+?):(\d+):(\d+)/g)].find(([, url]) =>
      files.has(url ?? ''),
    )
    this.file = files.get(frame?.[1] ?? '')
    this.line = Number(frame?.[2] ?? 1)
    this.column = Number(frame?.[3] ?? 1)
  }
}

declare global {
  // The generated shim modules read the host module objects from here while they evaluate.
  var __owSandboxHosts: Map<number, HostModules> | undefined
}

let nextHost = 0

const FROM_RE = /((?:^|[;\n\s])(?:import|export)\b[^'"`;]*?\bfrom\s*)(['"])([^'"\n]+)\2/g
const BARE_RE = /((?:^|[;\n\s])import\s*)(['"])([^'"\n]+)\2/g
const DYNAMIC_RE = /(\bimport\s*\(\s*)(['"])([^'"\n]+)\2(\s*\))/g

function specifiersOf(source: string): string[] {
  const found = new Set<string>()
  for (const re of [FROM_RE, BARE_RE, DYNAMIC_RE]) {
    for (const match of source.matchAll(re)) if (match[3]) found.add(match[3])
  }
  return [...found]
}

/** `./order`, `./order.js`, `./order.ts` (from any file) → `order.ts` when that file exists. */
function resolveRelative(specifier: string, files: ReadonlySet<string>): string | null {
  const stem = specifier.replace(/^\.\//, '').replace(/\.(js|ts|tsx|mjs)$/, '')
  for (const candidate of [`${stem}.ts`, `${stem}.tsx`]) if (files.has(candidate)) return candidate
  return null
}

const isIdentifierName = (name: string) => /^[A-Za-z_$][\w$]*$/.test(name)

/**
 * `export { __e0 as catch }` — the `as` form takes any IdentifierName, so exports named like
 * reserved words (`zod` has `catch`, `function`, `enum`, `null`, `void`, …) stay valid.
 */
function shimSource(
  hostId: number,
  specifier: string,
  host: Readonly<Record<string, unknown>>,
): string {
  const names = Object.keys(host).filter((key) => key !== 'default' && isIdentifierName(key))
  const lines = [
    `const __h = globalThis.__owSandboxHosts.get(${hostId})[${JSON.stringify(specifier)}];`,
  ]
  for (const [index, key] of names.entries())
    lines.push(`const __e${index} = __h[${JSON.stringify(key)}];`)
  lines.push(`export { ${names.map((key, index) => `__e${index} as ${key}`).join(', ')} };`)
  lines.push('export default ("default" in __h ? __h.default : __h);')
  return lines.join('\n')
}

const blobUrl = (source: string) =>
  URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))

/** Post-order over the import graph, so every file has a URL before the files that import it. */
function evaluationOrder(modules: ReadonlyMap<string, string>): string[] {
  const files = new Set(modules.keys())
  const order: string[] = []
  const state = new Map<string, 'open' | 'done'>()
  const visit = (file: string, chain: string[]) => {
    const current = state.get(file)
    if (current === 'done') return
    if (current === 'open')
      throw new Error(`These files import each other in a circle: ${[...chain, file].join(', ')}`)
    state.set(file, 'open')
    for (const spec of specifiersOf(modules.get(file) ?? '')) {
      if (!spec.startsWith('.')) continue
      const target = resolveRelative(spec, files)
      if (target === null) throw new Error(`${file} imports '${spec}', which is not open here`)
      visit(target, [...chain, file])
    }
    state.set(file, 'done')
    order.push(file)
  }
  for (const file of files) visit(file, [])
  return order
}

/** Import every module and return the exports by file name. Throws a `SandboxError`. */
export async function linkAndImport(
  modules: ReadonlyMap<string, string>,
  host: HostModules,
): Promise<ReadonlyMap<string, Readonly<Record<string, unknown>>>> {
  const files = new Set(modules.keys())
  const urls = new Map<string, string>()
  const shims = new Map<string, string>()
  const hostId = nextHost++
  const urlFor = (specifier: string, from: string): string => {
    if (specifier.startsWith('.'))
      return urls.get(resolveRelative(specifier, files) ?? '') ?? specifier
    const hostModule = host[specifier]
    if (!hostModule)
      throw new Error(
        `${from} imports '${specifier}'. The playground has ${Object.keys(host).join(', ')}`,
      )
    const url = shims.get(specifier) ?? blobUrl(shimSource(hostId, specifier, hostModule))
    shims.set(specifier, url)
    return url
  }

  const { stackTraceLimit } = Error
  // A broken definition throws deep inside core. Ten frames do not reach the reader's file.
  Error.stackTraceLimit = 50
  globalThis.__owSandboxHosts ??= new Map()
  globalThis.__owSandboxHosts.set(hostId, host)
  try {
    const order = evaluationOrder(modules)
    for (const file of order) {
      const point = (_match: string, head: string, quote: string, spec: string, tail = '') =>
        `${head}${quote}${urlFor(spec, file)}${quote}${tail}`
      const rewritten = (modules.get(file) ?? '')
        .replace(FROM_RE, (match, head, quote, spec) => point(match, head, quote, spec))
        .replace(BARE_RE, (match, head, quote, spec) => point(match, head, quote, spec))
        .replace(DYNAMIC_RE, (match, head, quote, spec, tail) =>
          point(match, head, quote, spec, tail),
        )
      urls.set(file, blobUrl(rewritten))
    }
    const namespaces = new Map<string, Readonly<Record<string, unknown>>>()
    for (const file of order) {
      const url = urls.get(file)
      if (url) namespaces.set(file, await import(/* @vite-ignore */ url))
    }
    return namespaces
  } catch (error) {
    throw new SandboxError(error, urls)
  } finally {
    Error.stackTraceLimit = stackTraceLimit
    for (const url of [...urls.values(), ...shims.values()]) URL.revokeObjectURL(url)
    globalThis.__owSandboxHosts.delete(hostId)
  }
}
