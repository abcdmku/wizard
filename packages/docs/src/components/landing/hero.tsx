import { Link } from '@tanstack/react-router'
import { site } from '../../lib/site'
import { CopyButton } from '../mdx/copy-button'

export function Hero() {
  return (
    <div className="hero">
      <h1>Durable workflows in plain TypeScript</h1>
      <p>
        OpenWizard runs multi-step work such as approvals, payments and onboarding. A run can wait
        for days, retry what failed and resume after a restart. It is a library, so there is no
        separate service to operate.
      </p>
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
