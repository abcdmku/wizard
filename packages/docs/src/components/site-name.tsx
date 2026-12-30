import { Link } from '@tanstack/react-router'
import { site, withBase } from '../lib/site'

export function SiteName() {
  return (
    <Link to="/" className="site-name" aria-label="OpenWizard home">
      <img src={withBase('/brand/openwizard.svg')} width={140} height={22} alt={site.name} />
    </Link>
  )
}
