/** Copy buttons. A page opened from a file may have no clipboard access, so there is a second way. */
import { h, setText } from './dom'
import { iconButton, setIcon } from './icons'

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const field = h('textarea', { 'aria-hidden': 'true', class: 'offscreen' })
    field.value = text
    document.body.append(field)
    field.select()
    // The only way left without permission for the clipboard.
    const isCopied = document.execCommand('copy')
    field.remove()
    return isCopied
  }
}

const SHOWN_MS = 1600

export function copyIcon(label: string, text: () => string): HTMLButtonElement {
  let timer: ReturnType<typeof setTimeout>
  const button: HTMLButtonElement = iconButton({
    name: 'copy',
    label,
    click: async () => {
      setIcon(button, 'copy', (await copy(text())) ? 'Copied' : 'Could not copy')
      button.dataset.copied = ''
      clearTimeout(timer)
      timer = setTimeout(() => {
        setIcon(button, 'copy', label)
        delete button.dataset.copied
      }, SHOWN_MS)
    },
  })
  return button
}

export function copyButton(label: string, text: () => string): HTMLButtonElement {
  let timer: ReturnType<typeof setTimeout>
  const button: HTMLButtonElement = h(
    'button',
    {
      type: 'button',
      class: 'button button-line button-copy',
      click: async () => {
        setText(button, (await copy(text())) ? 'Copied' : 'Could not copy')
        clearTimeout(timer)
        timer = setTimeout(() => setText(button, label), SHOWN_MS)
      },
    },
    label,
  )
  return button
}
