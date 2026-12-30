import { Link } from '@tanstack/react-router'
import { site } from '../../lib/site'
import { CopyButton } from '../mdx/copy-button'

export function Hero() {
  return (
    <div className="hero">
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
