import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { docsNavItems, docsPageMap, docsSections, prefetchPage } from '../lib/docs'
import { withBase } from '../lib/site'

export function DocsNav({
  currentSlug,
  onNavigate,
}: {
  readonly currentSlug: string
  readonly onNavigate?: (() => void) | undefined
}) {
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    const link = nav.current?.querySelector(`a[data-page="${CSS.escape(currentSlug)}"]`)
    link?.scrollIntoView({ block: 'nearest' })
  }, [currentSlug])

  const pageLink = (slug: string) => {
    const page = docsPageMap.get(slug)
    if (!page) return null
    const prefetch = () => prefetchPage(slug)
    return (
      <Link
        key={slug}
        to="/$"
        params={{ _splat: slug }}
        preload="intent"
        activeOptions={{ exact: true }}
        onMouseEnter={prefetch}
        onFocus={prefetch}
        onClick={onNavigate}
        aria-current={slug === currentSlug ? 'page' : undefined}
        data-page={slug}
      >
        {page.title}
      </Link>
    )
  }

  return (
    <nav ref={nav} className="docs-nav" aria-label="Documentation">
      {docsNavItems.map((item) => {
        if (item.type === 'page') return <section key={item.slug}>{pageLink(item.slug)}</section>
        const section = docsSections.find(({ id }) => id === item.id)
        if (!section) return null
        return (
          <section key={section.id}>
            <h2>{section.title}</h2>
            {section.slugs.map(pageLink)}
          </section>
        )
      })}
      <section>
        <a href={withBase('/typedoc/')}>Generated API</a>
      </section>
    </nav>
  )
}
