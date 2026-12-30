import { useParams } from '@tanstack/react-router'
import { Children, isValidElement, type ReactNode } from 'react'
import { Example } from '../map/demo'
import { demoFor } from '../map/demos'

/**
 * The opening of a page: its title, one paragraph and the code that follows. When the page teaches
 * one wizard, that code can run. `remarkPageHead` wraps the opening of every page in this.
 */
export function PageHead({ children }: { readonly children: ReactNode }) {
  const slug = useParams({ strict: false })._splat?.replace(/\/$/, '') ?? ''
  const demo = demoFor(slug)
  const [title, intro, ...code] = Children.toArray(children).filter(isValidElement)
  return (
    <>
      <header className="page-head">
        {title}
        {intro}
      </header>
      {demo ? <Example demo={demo}>{code}</Example> : code}
    </>
  )
}
