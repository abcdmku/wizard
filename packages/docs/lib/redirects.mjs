/**
 * Old addresses and the page each one moved to. The site is static, so `scripts/postbuild.mjs`
 * writes one small HTML page per entry. The READMEs on npm link to some of them.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const section = (from, to, slugs) =>
  Object.fromEntries([[from, to], ...slugs.map((slug) => [`${from}/${slug}`, `${to}/${slug}`])])

const lessons = [
  'needs',
  'forms',
  'branch',
  'wait',
  'failures',
  'save-resume',
  'children',
  'test',
  'inspect',
]
const packages = [
  'core',
  'react',
  'devtools',
  'durable',
  'drizzle',
  'http',
  'effect',
  'opentelemetry',
]
/** The dev server has no page here. Its README on the main branch documents it. */
const devServer = 'https://github.com/abcdmku/wizard/blob/main/packages/dev/README.md'

/** @type {Readonly<Record<string, string>>} old path to new path or URL, without a trailing slash */
export const redirects = {
  '/quickstart': '/getting-started',
  ...section('/guide', '/learn', lessons),
  ...section('/production', '/advanced', ['server', 'client', 'http', 'tracing']),
  ...section('/reference', '/packages', packages),
  '/guide/dev': devServer,
  '/reference/dev': devServer,
  '/packages/dev': devServer,

  // Pages that existed before the docs were rewritten to 26 pages.
  ...section('/api', '/packages', packages),
  '/learn/mental-model': '/learn',
  '/learn/steps': '/learn',
  '/learn/input': '/learn/forms',
  '/learn/events': '/learn/wait',
  '/learn/persistence': '/learn/save-resume',
  '/learn/results': '/getting-started',
  '/learn/testing': '/learn/test',
  '/advanced/graphs': '/learn/needs',
  '/advanced/nested': '/learn/children',
  '/advanced/events': '/learn/wait',
  '/advanced/recovery': '/learn/failures#retry-a-step',
  '/advanced/compensation': '/learn/failures#undo-finished-steps',
  '/advanced/persistence': '/learn/save-resume',
  '/advanced/durability': '/advanced/server',
  '/advanced/projections': '/advanced/client',
  '/advanced/operations': '/learn/inspect',
  '/recipes': '/examples',
  '/recipes/form': '/learn/forms',
  '/recipes/branching': '/learn/branch',
  '/recipes/parallel': '/learn/needs',
  '/recipes/nested': '/learn/children',
  '/examples/reference-systems': '/examples#read-a-larger-system',
}

/** `meta refresh` works without JavaScript. The script runs first and keeps the query and hash. */
function redirectHtml(target) {
  const [path, hash] = target.split('#')
  const fallback = JSON.stringify(hash ? `#${hash}` : '')
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<title>This page has moved</title>',
    '<meta name="robots" content="noindex">',
    `<link rel="canonical" href="${path}">`,
    `<script>location.replace(${JSON.stringify(path)}+location.search+(location.hash||${fallback}))</script>`,
    `<meta http-equiv="refresh" content="0; url=${target}">`,
    '</head>',
    `<body><p>This page has moved to <a href="${target}">${target}</a>.</p></body>`,
    '</html>',
    '',
  ].join('\n')
}

/** Write `<old>/index.html` for every redirect. Fails when a target is missing or an old path is a page. */
export function writeRedirects(outDir, base) {
  const prefix = base.replace(/\/$/, '')
  for (const [from, to] of Object.entries(redirects)) {
    const isExternal = to.startsWith('https://')
    const [path, hash] = to.split('#')
    if (!isExternal && !existsSync(resolve(outDir, `.${path}`, 'index.html')))
      throw new Error(`redirect ${from} points to ${to}, which is not a page`)
    const dir = resolve(outDir, `.${from}`)
    if (existsSync(resolve(dir, 'index.html'))) throw new Error(`redirect ${from} is a page`)
    mkdirSync(dir, { recursive: true })
    const target = isExternal ? to : `${prefix}${path}/${hash ? `#${hash}` : ''}`
    writeFileSync(resolve(dir, 'index.html'), redirectHtml(target))
  }
  return Object.keys(redirects).length
}
