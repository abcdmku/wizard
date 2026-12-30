/** The test explorer: an offline page that draws every workflow and runs its cases. */
import { address, onAddress } from './address'
import { findFlow } from './catalog'
import { h } from './dom'
import { createHeader } from './header'
import { createOverview } from './overview'
import { createSearch } from './search'
import { createWorkflow, type View } from './workflow'

const header = createHeader(createSearch())
const page = h('div', { class: 'page' })
document.body.prepend(header.element, page)

let slug: string | undefined
let view: View | undefined

/** An unknown workflow goes to the overview. */
function show() {
  const info = findFlow(address().slug)
  const next = info?.flow.slug ?? ''
  if (next !== slug) {
    view?.close()
    slug = next
    view = info ? createWorkflow(info) : createOverview()
    page.replaceChildren(view.element)
    header.update(next)
    document.title = next ? `${next} tests` : 'Workflow tests'
  }
  view?.update()
}

onAddress(show)
show()
