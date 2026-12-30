import { stringify } from './format'
import type { Sentence } from './tell'

export function SentenceText({ sentence }: { readonly sentence: Sentence }) {
  const { subject, text, value } = sentence
  return (
    <p title={`${subject ?? ''} ${text}`.trim()}>
      {subject && <strong>{subject} </strong>}
      {text}
      {value !== undefined && <code className="play-sentence-value">{stringify(value, 300)}</code>}
    </p>
  )
}
