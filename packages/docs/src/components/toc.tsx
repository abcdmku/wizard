import type { Heading } from '../lib/use-headings'

export function Toc({
  headings,
  active,
}: {
  readonly headings: readonly Heading[]
  readonly active: string | null
}) {
  if (headings.length < 2) return null
  return (
    <nav className="toc" aria-label="On this page">
      <h2>On this page</h2>
      {headings.map(({ id, text }) => (
        <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined}>
          {text}
        </a>
      ))}
    </nav>
  )
}
