/** The bar at the bottom of a card: what a reader can do, and the form that does it. */
import {
  type FormEvent,
  type ReactElement,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { reasonOf } from './connection'
import { Card, Problem } from './parts'

export interface Action {
  readonly label: string
  readonly isDisabled?: boolean
  readonly isMain?: boolean
  readonly run: () => unknown
  /** Asked first, in place of the buttons, with the word that means yes. */
  readonly question?: { readonly text: string; readonly yes: string }
}

/** Buttons that say why when the API refuses. The bar keeps its height while it asks. */
export function Actions({ actions }: { readonly actions: readonly Action[] }): ReactElement {
  const [asked, setAsked] = useState<Action>()
  const [problem, setProblem] = useState<string>()
  const [isBusy, setBusy] = useState(false)
  const attempt = async ({ run }: Action) => {
    setBusy(true)
    setProblem(undefined)
    try {
      await run()
    } catch (error) {
      setProblem(reasonOf(error))
    }
    setBusy(false)
    setAsked(undefined)
  }
  const button = (label: string, isDisabled: boolean, onClick: () => void, isMain = false) => (
    <button
      key={label}
      type="button"
      className="owd-button"
      data-main={isMain || undefined}
      disabled={isDisabled || isBusy}
      onClick={onClick}
    >
      {label}
    </button>
  )
  return (
    <>
      {asked?.question === undefined ? (
        <Problem text={problem} />
      ) : (
        <p className="owd-question" role="alert">
          {asked.question.text}
        </p>
      )}
      <div className="owd-buttons">
        {asked?.question === undefined ? (
          actions.map((action) =>
            button(
              action.label,
              action.isDisabled ?? false,
              () => (action.question === undefined ? attempt(action) : setAsked(action)),
              action.isMain,
            ),
          )
        ) : (
          <>
            {button(asked.question.yes, false, () => attempt(asked), true)}
            {button('Keep it', false, () => setAsked(undefined))}
          </>
        )}
      </div>
    </>
  )
}

/** A card that saves. `onSave` throws an `Error` with a sentence for what the reader must change. */
export function Form({
  title,
  submit,
  cancel = 'Cancel',
  onSave,
  onCancel,
  children,
}: {
  readonly title: string
  readonly submit: string
  readonly cancel?: string
  readonly onSave: () => unknown
  readonly onCancel: () => void
  readonly children: ReactNode
}): ReactElement {
  const id = useId()
  const form = useRef<HTMLFormElement>(null)
  const [problem, setProblem] = useState<string>()
  const [isSaving, setSaving] = useState(false)
  // The button that led here is gone, so the focus moves to the first field.
  useEffect(() => form.current?.querySelector<HTMLElement>('input, select')?.focus(), [])
  const save = async (submitted: FormEvent) => {
    submitted.preventDefault()
    setSaving(true)
    setProblem(undefined)
    try {
      await onSave()
    } catch (error) {
      setProblem(reasonOf(error))
    }
    setSaving(false)
  }
  return (
    <form ref={form} className="owd-form" onSubmit={save} aria-labelledby={id}>
      <Card
        title={<h3 id={id}>{title}</h3>}
        foot={
          <>
            <Problem text={problem} />
            <div className="owd-buttons">
              <button type="submit" className="owd-button" data-main disabled={isSaving}>
                {submit}
              </button>
              <button type="button" className="owd-button" onClick={onCancel}>
                {cancel}
              </button>
            </div>
          </>
        }
      >
        {children}
      </Card>
    </form>
  )
}

/** One line of text, with a sentence about it. */
export function Field({
  label,
  help,
  value,
  onChange,
  ...input
}: {
  readonly label: string
  readonly help?: string
  readonly value: string
  readonly onChange: (value: string) => void
  readonly type?: 'url'
  readonly required?: boolean
  readonly placeholder?: string
  readonly maxLength?: number
  readonly pattern?: string
}): ReactElement {
  const id = useId()
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        {...input}
        aria-describedby={help && `${id}-help`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {help && <p id={`${id}-help`}>{help}</p>}
    </>
  )
}
