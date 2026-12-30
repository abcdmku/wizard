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
    text: '#363d4b',
    keyword: '#214fff',
    string: '#1a7441',
    name: '#090b10',
    literal: '#9a5700',
    comment: '#616c81',
  }),
  dark: theme('openwizard-dark', 'dark', {
    text: '#c9d1df',
    keyword: '#94b8ff',
    string: '#8fd6a5',
    name: '#f9faff',
    literal: '#e8bd7a',
    comment: '#8c99af',
  }),
}
