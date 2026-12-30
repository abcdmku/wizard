import { createFileRoute } from '@tanstack/react-router'
import { Landing } from '../components/landing/landing'
import { site } from '../lib/site'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { property: 'og:title', content: `${site.name} | ${site.tagline}` },
      { property: 'og:description', content: site.description },
    ],
  }),
  component: Landing,
})
