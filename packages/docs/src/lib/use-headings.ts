import { type RefObject, useEffect, useState } from 'react'

export interface Heading {
  readonly id: string
  readonly text: string
}

/** Collects the article's h2 headings (rehype-slug gives them ids) and tracks the visible one. */
export function useHeadings(articleRef: RefObject<HTMLElement | null>) {
  const [items, setItems] = useState<readonly Heading[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)

  useEffect(() => {
    const article = articleRef.current
    if (!article) return
    const collect = () => {
      const headings = Array.from(article.querySelectorAll<HTMLHeadingElement>('h2[id]'))
      setActiveId((id) =>
        headings.some((heading) => heading.id === id) ? id : (headings[0]?.id ?? null),
      )
      setItems(
        headings
          .filter((heading) => heading.textContent)
          .map((heading) => ({
            id: heading.id,
            text: heading.textContent ?? '',
          })),
      )
    }
    collect()
    const observer = new MutationObserver(collect)
    observer.observe(article, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [articleRef])

  useEffect(() => {
    const article = articleRef.current
    if (!article || items.length === 0) {
      setActiveId(null)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        const first = visible[0]
        if (first) setActiveId(first.target.id)
      },
      { rootMargin: '-80px 0px -70% 0px' },
    )
    for (const item of items) {
      const element = article.querySelector<HTMLElement>(`#${CSS.escape(item.id)}`)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [articleRef, items])

  return { items, activeId }
}
