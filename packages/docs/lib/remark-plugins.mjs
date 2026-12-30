/**
 * Remark plugins of the docs site (run at build time inside the MDX compiler):
 *
 * - `remarkCodeFrom` — a fenced block whose meta carries `file="<repo-relative path>"` gets its
 *   body from that file (optionally `lines="3-10,14"`), so the examples pages embed the REAL,
 *   tested sources and can never drift. Missing files fail the build.
 * - `remarkRepoLinks` — a relative link to a repository file becomes its page on the site when it
 *   has one, and a GitHub URL otherwise. A link to a missing file fails the build.
 */
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, extname, relative, resolve } from 'node:path'
import { visit } from 'unist-util-visit'

const toPosix = (value) => value.replace(/\\/g, '/')

const LANG_BY_EXT = {
  '.ts': 'ts',
  '.tsx': 'tsx',
  '.js': 'js',
  '.mjs': 'js',
  '.json': 'json',
  '.css': 'css',
  '.md': 'md',
  '.html': 'html',
  '.yml': 'yaml',
  '.yaml': 'yaml',
  '.sh': 'sh',
}

function selectLines(content, spec) {
  const lines = content.split('\n')
  const picked = []
  for (const part of spec.split(',')) {
    const [a, b] = part
      .trim()
      .split('-')
      .map((n) => Number.parseInt(n, 10))
    const start = Number.isNaN(a) ? 1 : a
    const end = b === undefined || Number.isNaN(b) ? start : b
    for (let i = start; i <= end && i <= lines.length; i += 1) picked.push(lines[i - 1])
  }
  // An excerpt from inside a function starts at the margin.
  const indents = picked.filter((line) => line.trim()).map((line) => line.search(/\S/))
  const margin = Math.min(...indents)
  return picked.map((line) => line.slice(margin)).join('\n')
}

/** @param {{ repoRoot: string }} options */
export function remarkCodeFrom({ repoRoot }) {
  return (tree, file) => {
    visit(tree, 'code', (node) => {
      const fileMatch = node.meta?.match(/(?:^|\s)file="([^"]+)"/)
      if (!fileMatch) return
      const source = resolve(repoRoot, fileMatch[1])
      if (!existsSync(source)) {
        throw new Error(`${file.path}: code fence file="${fileMatch[1]}" does not exist`)
      }
      let content = readFileSync(source, 'utf8').replace(/\r\n/g, '\n').replace(/\n+$/, '')
      const linesMatch = node.meta.match(/(?:^|\s)lines="([^"]+)"/)
      if (linesMatch) content = selectLines(content, linesMatch[1])
      node.value = content
      node.lang ??= LANG_BY_EXT[extname(source)] ?? 'text'
      if (!/(?:^|\s)title=/.test(node.meta)) node.meta += ` title="${basename(source)}"`
    })
  }
}

/** Generated flow guides have a page on the site. Every other file opens in the repository. */
function siteRouteFor(repoPath) {
  const flow = repoPath.match(/^docs\/flows\/([\w-]+)\.md$/)?.[1]
  return flow && (flow === 'README' ? '/flows' : `/flows/${flow}`)
}

/**
 * Pages link to files of the repository by relative path, so an editor can follow them.
 * @param {{ repoRoot: string, sourceUrl: string }} options
 */
export function remarkRepoLinks({ repoRoot, sourceUrl }) {
  return (tree, file) => {
    if (!file.path) return
    const rewrite = (node) => {
      const url = node.url
      if (!url || /^(?:[a-z]+:|\/|#)/i.test(url)) return
      const [target, hash] = url.split('#')
      const absolute = resolve(dirname(file.path), target)
      const repoPath = toPosix(relative(repoRoot, absolute))
      if (repoPath.startsWith('..') || !existsSync(absolute))
        throw new Error(`${file.path}: link "${url}" does not lead to a file of the repository`)
      const suffix = hash ? `#${hash}` : ''
      node.url = (siteRouteFor(repoPath) ?? `${sourceUrl}/${repoPath}`) + suffix
    }
    visit(tree, 'link', rewrite)
    visit(tree, 'definition', rewrite)
  }
}

/**
 * Wrap a page's title, its first paragraph and the code that directly follows in `<PageHead>`, so
 * the first screen can show the wizard running beside its source.
 * @param {{ pagesRoot: string }} options
 */
export function remarkPageHead({ pagesRoot }) {
  return (tree, file) => {
    if (!file.path || !toPosix(file.path).startsWith(toPosix(pagesRoot))) return
    const [title, intro, ...rest] = tree.children
    if (title?.type !== 'heading' || title.depth !== 1 || intro?.type !== 'paragraph') {
      throw new Error(`${file.path}: start with a title and one paragraph`)
    }
    const end = rest.findIndex((node) => node.type !== 'code')
    const children = [title, intro, ...rest.slice(0, end < 0 ? rest.length : end)]
    const head = { type: 'mdxJsxFlowElement', name: 'PageHead', attributes: [], children }
    tree.children.splice(0, children.length, head)
  }
}
