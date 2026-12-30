import { Link } from '@tanstack/react-router'
import { Link2 } from 'lucide-react'
import type { MDXComponents } from 'mdx/types'
import { type ComponentPropsWithoutRef, useRef } from 'react'
import { withBase } from '../../lib/site'
import { DevtoolsDemo } from '../devtools/devtools-demo'
import { Demo } from '../map/demo'
import { Badge, Callout, Step, Steps, Tab, Tabs } from './blocks'
import { CopyButton } from './copy-button'
import { PageHead } from './page-head'
import { Story } from './story'

/** Docs routes navigate client-side; generated files use base-prefixed ordinary anchors. */
function MdxAnchor({ href, children, className, title }: ComponentPropsWithoutRef<'a'>) {
  if (typeof href === 'string' && href.startsWith('/') && !href.startsWith('//')) {
    const [pathAndQuery = '', hash] = href.split('#')
    const [path = '', query] = pathAndQuery.split('?')
    const slug = path.replace(/^\/+/, '').replace(/\/+$/, '')
    if (slug === 'typedoc' || slug.startsWith('typedoc/') || slug.startsWith('pagefind/')) {
      return (
        <a href={withBase(href)} className={className} title={title}>
          {children}
        </a>
      )
    }
    const shared = { className, title, ...(hash ? { hash } : {}) }
    if (slug === 'playground') {
      const search = Object.fromEntries(new URLSearchParams(query ?? ''))
      return (
        <Link to="/playground" search={search} {...shared}>
          {children}
        </Link>
      )
    }
    if (slug === '') {
      return (
        <Link to="/" {...shared}>
          {children}
        </Link>
      )
    }
    return (
      <Link to="/$" params={{ _splat: slug }} {...shared}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} className={className} title={title}>
      {children}
    </a>
  )
}

/** The TOC reads textContent, so the permalink is an icon with an accessible name. */
function heading(Tag: 'h2' | 'h3') {
  return function Heading({ id, children, ...props }: ComponentPropsWithoutRef<'h2'>) {
    return (
      <Tag id={id} {...props}>
        {children}
        {id && (
          <a
            className="heading-link no-style"
            href={`#${encodeURIComponent(id)}`}
            aria-label={`Link to ${id.replaceAll('-', ' ')}`}
          >
            <Link2 aria-hidden="true" size={17} />
          </a>
        )}
      </Tag>
    )
  }
}

/** Keep extra controls outside the pre, so only the source text is copied. */
function Pre(props: ComponentPropsWithoutRef<'pre'>) {
  const ref = useRef<HTMLPreElement>(null)
  return (
    <div className="code-block">
      <pre ref={ref} {...props} />
      <CopyButton text={() => ref.current?.textContent ?? ''} label="Copy code" />
    </div>
  )
}

function Table(props: ComponentPropsWithoutRef<'table'>) {
  return (
    <div className="article-table">
      <table {...props} />
    </div>
  )
}

export const mdxComponents: MDXComponents = {
  a: MdxAnchor,
  h2: heading('h2'),
  h3: heading('h3'),
  pre: Pre,
  table: Table,
  Badge,
  Callout,
  Steps,
  Step,
  Tabs,
  Tab,
  Demo,
  DevtoolsDemo,
  PageHead,
  Story,
}
