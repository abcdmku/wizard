import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import ts from 'typescript'

const roots = ['packages/docs/snippets/agents', 'examples', 'systems']
const ignored = new Set([
  'node_modules',
  'build',
  'dist',
  'artifacts',
  'coverage',
  'playwright-report',
  'test-results',
  '__tests__',
  'test',
  'tests',
  'e2e',
  'tmp',
])

// Keep repository paths portable. Do not follow links into dependencies or other checkouts.
function* sources(root, dir) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory() && !ignored.has(entry.name)) {
      yield* sources(root, path)
    } else if (
      entry.isFile() &&
      /\.[cm]?tsx?$/.test(path) &&
      !/\.(test(-d)?|spec|d|config)\.[^.]+$/.test(path)
    ) {
      yield path
    }
  }
}

function callee(expr) {
  if (ts.isIdentifier(expr)) return expr.text
  if (ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression)) {
    return `${expr.expression.text}.${expr.name.text}`
  }
}

function factoryResult(fn) {
  if (
    !fn.body ||
    fn.asteriskToken ||
    fn.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)
  )
    return
  if (!ts.isBlock(fn.body)) return fn.body
  return fn.body.statements.find(ts.isReturnStatement)?.expression
}

// A child declared beside its parent already appears on the parent's page.
function collectChildren(builder, children) {
  const binding = builder?.parameters?.[0]?.name
  if (!binding) return
  const child = ts.isIdentifier(binding)
    ? `${binding.text}.child`
    : binding.elements.find((item) => (item.propertyName ?? item.name)?.text === 'child')?.name.text
  if (!child) return
  function visit(node) {
    if (ts.isCallExpression(node) && callee(node.expression) === child) {
      const arg = node.arguments[0]
      if (arg && ts.isIdentifier(arg)) children.add(arg.text)
    }
    ts.forEachChild(node, visit)
  }
  visit(builder.body)
}

// Only collect local definitions. Following re-exports would also pull in app entry points.
function definitions(file, text) {
  if (!text.includes('defineWizard') || !text.includes('@openwizard/core')) return []
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest)
  // A partial parse while editing must not turn an existing page into an orphan.
  const error = source.parseDiagnostics[0]
  if (error) {
    const { line } = source.getLineAndCharacterOfPosition(error.start)
    throw new Error(
      `${file}:${line + 1} ${ts.flattenDiagnosticMessageText(error.messageText, '\n')}`,
    )
  }
  const constructors = new Set()
  const factories = new Map()
  const variables = new Map()
  const names = new Map()
  for (const s of source.statements) {
    if (
      ts.isImportDeclaration(s) &&
      s.moduleSpecifier.text === '@openwizard/core' &&
      !s.importClause?.isTypeOnly
    ) {
      const bindings = s.importClause?.namedBindings
      if (!bindings) continue
      if (ts.isNamespaceImport(bindings)) {
        constructors.add(`${bindings.name.text}.defineWizard`)
      } else {
        for (const item of bindings.elements) {
          if (!item.isTypeOnly && (item.propertyName ?? item.name).text === 'defineWizard')
            constructors.add(item.name.text)
        }
      }
    } else if (ts.isFunctionDeclaration(s) && s.name) {
      factories.set(s.name.text, factoryResult(s))
    } else if (ts.isVariableStatement(s)) {
      for (const v of s.declarationList.declarations) {
        if (!ts.isIdentifier(v.name) || !v.initializer) continue
        const init = ts.skipOuterExpressions(v.initializer)
        if (ts.isArrowFunction(init) || ts.isFunctionExpression(init))
          factories.set(v.name.text, factoryResult(init))
        variables.set(v.name.text, init)
        if (s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword))
          names.set(v.name.text, v.name.text)
      }
    } else if (
      ts.isExportDeclaration(s) &&
      !s.moduleSpecifier &&
      !s.isTypeOnly &&
      s.exportClause &&
      ts.isNamedExports(s.exportClause)
    ) {
      for (const item of s.exportClause.elements) {
        if (!item.isTypeOnly) names.set((item.propertyName ?? item.name).text, item.name.text)
      }
    }
  }

  const children = new Set()
  const found = []
  for (const [local, name] of names) {
    let call = variables.get(local)
    if (!call || !ts.isCallExpression(call)) continue
    const result = factories.get(callee(call.expression))
    if (result) call = ts.skipOuterExpressions(result)
    if (!ts.isCallExpression(call) || !constructors.has(callee(call.expression))) continue
    found.push([local, name])
    collectChildren(call.arguments[1], children)
  }
  return found.filter(([local]) => !children.has(local)).map(([, name]) => name)
}

function kebab(value) {
  return value
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function slugFor(source, name) {
  const [area, project] = source.split('/')
  if (area === 'examples') return kebab(`${project.replace(/^(\d+)-.*/, '$1')}-${name}`)
  if (area === 'systems') return kebab(project.replace(/^\d+-/, ''))
  return kebab(name)
}

/** Discover exported TypeScript definitions without importing or running application code. */
export async function discoverFlows(root = resolve(import.meta.dirname, '../..')) {
  const groups = new Map()
  for (const dir of roots) {
    if (!existsSync(join(root, dir))) continue
    for (const source of [...sources(root, dir)].sort()) {
      for (const name of definitions(source, readFileSync(join(root, source), 'utf8'))) {
        const slug = slugFor(source, name)
        if (!groups.has(slug)) groups.set(slug, [])
        groups.get(slug).push([source, name])
      }
    }
  }

  const pages = new Map()
  for (const [group, entries] of groups) {
    // Preserve the system's main review link if additional workflows appear.
    const main = entries.find(
      ([path]) => path.startsWith('systems/') && /[/-](work)?flow\.[^.]+$/.test(path),
    )
    for (const entry of entries) {
      const [source, name] = entry
      let slug = group
      if (entries.length > 1 && entry !== main) {
        const path = source
          .split('/')
          .slice(2)
          .join('/')
          .replace(/\.[^.]+$/, '')
        const suffix = source.startsWith('systems/') ? `${path}-${name}` : path
        slug = kebab(`${group}-${suffix}`)
      }
      if (!slug || slug === 'readme' || pages.has(slug)) {
        const conflict = pages.get(slug)?.join('#') ?? 'a reserved page name'
        throw new Error(
          `${source}#${name} conflicts with ${conflict} for docs/flows/${slug}.md. Rename the export.`,
        )
      }
      pages.set(slug, [source, name])
    }
  }
  return Object.fromEntries(pages)
}
