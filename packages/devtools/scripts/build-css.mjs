#!/usr/bin/env node
/** Join `src/styles/*.css` into `dist/style.css`, so an app imports one file. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
/** In cascade order: the variables and shared rules come before the parts. */
const SHEETS = [
  'theme',
  'controls',
  'map',
  'step',
  'events',
  'timeline',
  'panel',
  'menu',
  'admin',
  'admin-parts',
]

const css = SHEETS.map((name) =>
  readFileSync(new URL(`src/styles/${name}.css`, root), 'utf8'),
).join('\n')
mkdirSync(new URL('dist/', root), { recursive: true })
writeFileSync(new URL('dist/style.css', root), css)
console.log('[devtools] wrote dist/style.css')
