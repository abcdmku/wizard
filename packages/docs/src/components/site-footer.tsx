import { Link } from '@tanstack/react-router'
import { site, withBase } from '../lib/site'
import { SiteName } from './site-name'

const columns = [
  {
    title: 'Learn',
    links: [
      ['getting-started', 'Quickstart'],
      ['learn', 'Guide'],
      ['examples', 'Examples'],
    ],
  },
  {
    title: 'Production',
    links: [
      ['advanced', 'Checklist'],
      ['advanced/server', 'Run on a server'],
      ['advanced/http', 'HTTP and webhooks'],
    ],
  },
  {
    title: 'Reference',
    links: [
      ['packages', 'Packages'],
      ['packages/core', 'Core'],
      ['packages/react', 'React'],
    ],
  },
] as const

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div>
        <SiteName />
        <p>Open source under the MIT license.</p>
      </div>
      {columns.map(({ title, links }) => (
        <nav key={title} aria-label={title}>
          <h2>{title}</h2>
          {links.map(([slug, label]) => (
            <Link key={slug} to="/$" params={{ _splat: slug }}>
              {label}
            </Link>
          ))}
        </nav>
      ))}
      <nav aria-label="Project">
        <h2>Project</h2>
        <a href={site.repositoryUrl}>GitHub</a>
        <a href={site.npmUrl}>npm</a>
        <a href={withBase('/typedoc/')}>Generated API</a>
      </nav>
    </footer>
  )
}
