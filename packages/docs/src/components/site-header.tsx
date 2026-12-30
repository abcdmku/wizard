import { Link } from '@tanstack/react-router'
import { Menu, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import { site } from '../lib/site'
import { SearchDialog } from './search-dialog'
import { ThemeToggle } from './theme-toggle'

/** Everything in the docs sidebar except the package reference. */
const isGuide = (slug: string | undefined) => Boolean(slug) && !isReference(slug)
const isReference = (slug: string | undefined) =>
  slug === 'packages' || Boolean(slug?.startsWith('packages/'))

interface SiteHeaderProps {
  readonly currentSlug?: string
  /** More navigation for the phone menu, below the main links. */
  readonly menu?: (close: () => void) => ReactNode
}

function MainLinks({ currentSlug }: { readonly currentSlug?: string | undefined }) {
  const exact = { exact: true }
  return (
    <>
      <Link
        to="/$"
        params={{ _splat: 'getting-started' }}
        activeOptions={exact}
        data-current={isGuide(currentSlug) ? '' : undefined}
      >
        Docs
      </Link>
      <Link
        to="/$"
        params={{ _splat: 'packages' }}
        activeOptions={exact}
        data-current={isReference(currentSlug) ? '' : undefined}
      >
        Reference
      </Link>
      <Link to="/flows">Flows</Link>
      <Link to="/playground">Playground</Link>
    </>
  )
}

export function SiteHeader({ currentSlug, menu }: SiteHeaderProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = () => dialog.current?.close()

  // The menu is for narrow screens. Do not leave it open when the window grows.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1001px)')
    const onChange = () => dialog.current?.close()
    wide.addEventListener('change', onChange)
    return () => wide.removeEventListener('change', onChange)
  }, [])

  return (
    <header className="site-header">
      <Link to="/" className="site-name" aria-label="OpenWizard home">
        <Mark />
        <span>{site.name}</span>
      </Link>
      <nav className="site-links" aria-label="Main">
        <MainLinks currentSlug={currentSlug} />
      </nav>
      <div className="site-tools">
        <SearchDialog />
        <ThemeToggle />
        <a
          href={site.repositoryUrl}
          className="site-tool site-github"
          aria-label="GitHub repository"
        >
          <GithubMark />
        </a>
        <button
          type="button"
          className="site-tool site-menu"
          onClick={() => dialog.current?.showModal()}
          aria-haspopup="dialog"
          aria-label="Open menu"
        >
          <Menu aria-hidden="true" />
        </button>
      </div>
      <dialog ref={dialog} className="menu" aria-label="Menu">
        <button type="button" className="site-tool" onClick={close} aria-label="Close menu">
          <X aria-hidden="true" />
        </button>
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: Enter on a link also fires click */}
        <nav className="menu-links" aria-label="Site" onClick={close}>
          <MainLinks currentSlug={currentSlug} />
        </nav>
        {menu?.(close)}
      </dialog>
    </header>
  )
}

/** A W drawn as a flow, from an open stop to a finished one. */
function Mark() {
  return (
    <svg className="site-mark" viewBox="0 0 32 24" fill="none" aria-hidden="true">
      <path
        d="M5 5l6 14 5-10 5 10 6-14"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <circle cx="5" cy="5" r="3" fill="var(--bg)" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="27" cy="5" r="4" fill="currentColor" />
    </svg>
  )
}

function GithubMark() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}
