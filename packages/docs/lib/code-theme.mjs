/** Two quiet code themes. Structure is soft blue, strings are soft green, everything else is grey. */

const theme = (name, type, { text, keyword, string, name: fn, literal, comment }) => ({
  name,
  type,
  colors: { 'editor.foreground': text },
  tokenColors: [
    { settings: { foreground: text } },
    { scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: comment } },
    {
      scope: ['keyword', 'storage', 'keyword.operator.new', 'keyword.operator.expression'],
      settings: { foreground: keyword },
    },
    { scope: ['keyword.operator', 'punctuation'], settings: { foreground: comment } },
    { scope: ['string', 'punctuation.definition.string'], settings: { foreground: string } },
    { scope: ['entity.name.function', 'support.function'], settings: { foreground: fn } },
    {
      scope: ['constant', 'constant.numeric', 'constant.language'],
      settings: { foreground: literal },
    },
  ],
})

export const codeThemes = {
  light: theme('openwizard-light', 'light', {
    text: '#3f3f46',
    keyword: '#2d5bd0',
    string: '#1a7441',
    name: '#09090b',
    literal: '#9a5700',
    comment: '#6b6b76',
  }),
  dark: theme('openwizard-dark', 'dark', {
    text: '#c8c8d0',
    keyword: '#8fb4ff',
    string: '#8fd6a5',
    name: '#fafafa',
    literal: '#e8bd7a',
    comment: '#80808c',
  }),
}
