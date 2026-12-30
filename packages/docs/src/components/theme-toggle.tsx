import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../theme/theme-provider'

/** Follows the system until the reader picks a side. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const next = resolvedTheme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      className="site-tool"
      aria-label={`Switch to ${next} theme`}
      onClick={() => setTheme(next)}
    >
      {next === 'dark' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
    </button>
  )
}
