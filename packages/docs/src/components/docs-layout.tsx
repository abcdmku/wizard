import { Link } from '@tanstack/react-router'
import { type ReactNode, useRef } from 'react'
import { type DocsPage, docsSections, siblingPage } from '../lib/docs'
import { site } from '../lib/site'
import { useHeadings } from '../lib/use-headings'
import { DocsNav } from './docs-nav'
import { SiteHeader } from './site-header'
import { Toc } from './toc'

export function DocsLayout({
  page,
  children,
}: {
  readonly page: DocsPage
  readonly children: ReactNode
}) {
  const article = useRef<HTMLElement | null>(null)
  const { items, activeId } = useHeadings(article)
  const section = docsSections.find(({ id }) => id === page.section)
  const pager = [
    ['Previous', siblingPage(page.slug, -1)],
    ['Next', siblingPage(page.slug, 1)],
  ] as const
  return (
    <>
      <SiteHeader
        currentSlug={page.slug}
        menu={(close) => <DocsNav currentSlug={page.slug} onNavigate={close} />}
      />
      <div className="docs-body">
        <aside className="docs-side">
          <DocsNav currentSlug={page.slug} />
        </aside>
        <main>
          {section && <p className="docs-section">{section.title}</p>}
          <article ref={article} className="article" data-pagefind-body>
            {children}
          </article>
          <nav className="pager" aria-label="More pages">
            {pager.map(
              ([label, target]) =>
                target && (
                  <Link
                    key={label}
                    to="/$"
                    params={{ _splat: target.slug }}
                    preload="intent"
                    data-direction={label}
                  >
                    <span>{label}</span>
                    {target.title}
                  </Link>
                ),
            )}
          </nav>
          <a className="docs-edit" href={`${site.editBase}/${page.sourcePath}`}>
            Edit this page on GitHub
          </a>
        </main>
        <aside className="docs-toc">
          <Toc headings={items} active={activeId} />
        </aside>
      </div>
    </>
  )
}
