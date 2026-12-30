/** The editor's version of `lib/code-theme.mjs`: soft blue keywords, soft green strings, grey text. */
import type { editor } from 'monaco-editor/editor/editor.api.js'
import type { Monaco } from './monaco-setup'

export const themeName = (theme: 'light' | 'dark') => `openwizard-${theme}`

interface Palette {
  readonly paper: string
  readonly raised: string
  readonly text: string
  readonly keyword: string
  readonly string: string
  readonly comment: string
  readonly quiet: string
  readonly fault: string
}

const LIGHT: Palette = {
  paper: '#ffffff',
  raised: '#fafafa',
  text: '#3f3f46',
  keyword: '#2d5bd0',
  string: '#1a7441',
  comment: '#6b6b76',
  quiet: '#d8dbe4',
  fault: '#dc2626',
}

const DARK: Palette = {
  paper: '#101011',
  raised: '#1a1a1d',
  text: '#c8c8d0',
  keyword: '#8fb4ff',
  string: '#8fd6a5',
  comment: '#80808c',
  quiet: '#2c2c33',
  fault: '#f87171',
}

function themeData(base: 'vs' | 'vs-dark', palette: Palette): editor.IStandaloneThemeData {
  const { paper, raised, text, keyword, string, comment, quiet, fault } = palette
  const rule = (token: string, color: string) => ({ token, foreground: color.slice(1) })
  return {
    base,
    inherit: true,
    rules: [
      rule('', text),
      rule('comment', comment),
      rule('keyword', keyword),
      rule('string', string),
      rule('number', string),
      rule('regexp', string),
      rule('type', text),
      rule('identifier', text),
      rule('delimiter', comment),
      rule('delimiter.bracket', comment),
    ],
    colors: {
      'editor.background': paper,
      'editor.foreground': text,
      'editorLineNumber.foreground': comment,
      'editorLineNumber.activeForeground': text,
      'editorCursor.foreground': keyword,
      'editor.selectionBackground': quiet,
      'editor.inactiveSelectionBackground': quiet,
      'editorIndentGuide.background1': paper,
      'editorIndentGuide.activeBackground1': quiet,
      'editorBracketMatch.background': quiet,
      'editorBracketMatch.border': quiet,
      ...Object.fromEntries(
        [1, 2, 3, 4, 5, 6].map((depth) => [`editorBracketHighlight.foreground${depth}`, comment]),
      ),
      'editorError.foreground': fault,
      'editorWidget.background': raised,
      'editorWidget.border': raised,
      'editorHoverWidget.background': raised,
      'editorHoverWidget.border': raised,
      'editorSuggestWidget.background': raised,
      'editorSuggestWidget.border': raised,
      'editorSuggestWidget.selectedBackground': quiet,
      'widget.shadow': '#00000000',
      'scrollbarSlider.background': quiet,
      'scrollbarSlider.hoverBackground': comment,
      'scrollbar.shadow': '#00000000',
      focusBorder: keyword,
    },
  }
}

export function defineThemes(monaco: Monaco): void {
  monaco.editor.defineTheme(themeName('light'), themeData('vs', LIGHT))
  monaco.editor.defineTheme(themeName('dark'), themeData('vs-dark', DARK))
}
