import { fileURLToPath } from 'node:url'
import mdx from '@mdx-js/rollup'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import rehypePrettyCode from 'rehype-pretty-code'
import rehypeSlug from 'rehype-slug'
import remarkGfm from 'remark-gfm'
import { defineConfig } from 'vite'
import { resolveBasePath, resolveSourceBranch } from './lib/build-environment.mjs'
import { codeThemes } from './lib/code-theme.mjs'
import { buildDocsManifest } from './lib/docs-manifest.mjs'
import { flowPaths } from './lib/flow-paths.mjs'
import { remarkCodeFrom, remarkPageHead, remarkRepoLinks } from './lib/remark-plugins.mjs'
import { docsManifestPlugin, flowsPlugin, monacoLibsPlugin } from './lib/vite-plugins.mjs'

const docsRoot = fileURLToPath(new URL('.', import.meta.url))
const repoRoot = fileURLToPath(new URL('../..', import.meta.url))
const pagesRoot = fileURLToPath(new URL('./pages', import.meta.url))
const sourceUrl = `https://github.com/${process.env.GITHUB_REPOSITORY ?? 'abcdmku/wizard'}/blob/${resolveSourceBranch()}`

const base = resolveBasePath()
const prerenderPages = [
  ...buildDocsManifest(docsRoot).prerenderPages,
  '/playground',
  ...flowPaths(repoRoot),
]

export default defineConfig({
  base,
  define: { 'import.meta.env.VITE_SOURCE_URL': JSON.stringify(sourceUrl) },
  // Markdown imported from outside this package (READMEs, design docs) is compiled to modules
  // importing react / @mdx-js/react: `dedupe` resolves those from here, not from the repo root.
  // Test fixtures outside the workspace packages also share the site's core and test scheduler.
  resolve: { dedupe: ['react', 'react-dom', '@mdx-js/react', '@openwizard/core'] },
  optimizeDeps: { exclude: ['virtual:docs-manifest', 'virtual:flows', 'virtual:monaco-libs'] },
  worker: { format: 'es' },
  plugins: [
    docsManifestPlugin(docsRoot),
    monacoLibsPlugin(docsRoot),
    flowsPlugin(repoRoot),
    {
      enforce: 'pre',
      ...mdx({
        providerImportSource: '@mdx-js/react',
        remarkPlugins: [
          remarkGfm,
          [remarkCodeFrom, { repoRoot }],
          [remarkRepoLinks, { repoRoot, sourceUrl }],
          [remarkPageHead, { pagesRoot }],
        ],
        rehypePlugins: [
          rehypeSlug,
          [
            rehypePrettyCode,
            {
              theme: codeThemes,
              keepBackground: false,
              defaultLang: 'plaintext',
              bypassInlineCode: true,
            },
          ],
        ],
      }),
    },
    tailwindcss(),
    tanstackStart({
      prerender: {
        enabled: true,
        crawlLinks: false,
        autoSubfolderIndex: true,
        failOnError: true,
      },
      pages: prerenderPages.map((path) => ({ path, prerender: { enabled: true } })),
    }),
    react(),
  ],
})
