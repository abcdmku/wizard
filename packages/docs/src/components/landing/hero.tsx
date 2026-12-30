import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { site } from '../../lib/site'
import { CopyButton } from '../mdx/copy-button'

export function Hero() {
  const art = useRef<HTMLDivElement>(null)

  // Browsers with scroll timelines move the artwork entirely in CSS.
  useEffect(() => {
    const layer = art.current
    if (!layer || CSS.supports('animation-timeline: scroll(root)')) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => {
      const offset = Math.max(0, Math.min(window.scrollY, 600)) * 0.3
      layer.style.transform = `translateY(${offset}px)`
    }
    const sync = () => {
      window.removeEventListener('scroll', update)
      if (reduced.matches) layer.style.removeProperty('transform')
      else {
        update()
        window.addEventListener('scroll', update, { passive: true })
      }
    }
    sync()
    reduced.addEventListener('change', sync)
    return () => {
      window.removeEventListener('scroll', update)
      reduced.removeEventListener('change', sync)
    }
  }, [])

  return (
    <div className="hero">
      <div className="hero-backdrop" aria-hidden="true">
        <div ref={art} className="hero-art" />
      </div>
      <h1>{site.tagline}</h1>
      <p>{site.description}</p>
      <div className="hero-actions">
        <Link
          className="button button-big"
          to="/$"
          params={{ _splat: 'getting-started' }}
          preload="intent"
        >
          Get started
        </Link>
        <span className="install">
          <code>{site.installCommand}</code>
          <CopyButton text={site.installCommand} label="Copy install command" />
        </span>
      </div>
    </div>
  )
}
