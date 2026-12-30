/** What the search dialog can find: pages by title at once, then the text of every page. */
import { docsPages, docsSections } from './docs'
import { withBase } from './site'

export interface SearchHit {
  readonly url: string
  readonly title: string
  /** Where the hit is, or what it is about. */
  readonly about: string
  /** Matched text with `<mark>` elements, from our own prerendered pages. */
  readonly excerpt?: string
}

export interface SearchGroup {
  readonly title: string
  readonly hits: readonly SearchHit[]
}

interface PagefindData {
  readonly url: string
  readonly excerpt: string
  readonly meta: { readonly title?: string }
  readonly sub_results?: ReadonlyArray<{
    readonly title: string
    readonly url: string
    readonly excerpt: string
  }>
}

interface Pagefind {
  search(query: string): Promise<{
    readonly results: ReadonlyArray<{ data(): Promise<PagefindData> }>
  }>
}

const sectionOf = (id: string | null) => docsSections.find((section) => section.id === id)?.title

const pages: readonly SearchHit[] = docsPages.map(({ slug, title, section }) => ({
  url: withBase(`/${slug}`),
  title,
  about: sectionOf(section) ?? 'Docs',
}))

const places: readonly SearchHit[] = [
  { url: withBase('/playground'), title: 'Playground', about: 'Edit and run an example' },
  { url: withBase('/flows'), title: 'Flows', about: 'Every wizard in the repository' },
]

/** Shown before anything is typed. */
export const START: readonly SearchGroup[] = [
  { title: 'Go to', hits: [...pages.slice(0, 6), ...places] },
]

/** Flows load with the first search, because their maps are large. */
let flowHits: Promise<readonly SearchHit[]> | undefined
function loadFlows() {
  flowHits ??= import('virtual:flows').then(({ flows }) =>
    flows.map(({ slug, graph }) => ({
      url: withBase(`/flows/${slug}`),
      title: graph.name,
      about: graph.description ?? 'Flow',
    })),
  )
  return flowHits
}

const matching = (hits: readonly SearchHit[], query: string, limit: number) => {
  const words = query.toLowerCase().split(/\s+/)
  const text = (hit: SearchHit) => `${hit.title} ${hit.about}`.toLowerCase()
  return hits.filter((hit) => words.every((word) => text(hit).includes(word))).slice(0, limit)
}

export async function searchTitles(query: string): Promise<readonly SearchGroup[]> {
  return [
    { title: 'Pages', hits: matching([...pages, ...places], query, 5) },
    { title: 'Flows', hits: matching(await loadFlows(), query, 4) },
  ]
}

let pagefind: Promise<Pagefind> | undefined

/** The index is made by `postbuild.mjs`, so the dev server has none and finds nothing here. */
export async function searchText(query: string): Promise<SearchGroup> {
  try {
    pagefind ??= import(
      /* @vite-ignore */ `${import.meta.env.BASE_URL}pagefind/pagefind.js`
    ) as Promise<Pagefind>
    const { results } = await (await pagefind).search(query)
    const found = await Promise.all(results.slice(0, 6).map((result) => result.data()))
    const hits = found.map(({ url, excerpt, meta, sub_results: parts = [] }) => {
      const page = meta.title ?? url
      const part = parts[0]
      return part && part.title !== page
        ? { url: part.url, title: part.title, about: page, excerpt: part.excerpt }
        : { url, title: page, about: '', excerpt }
    })
    return { title: 'In the text', hits }
  } catch {
    return { title: 'In the text', hits: [] }
  }
}
