import type { OpenAPIDocument } from '@openwizard/http'
import { type ReactElement, useState } from 'react'
import { Icon } from '../../ui/Icon'
import { follow, type Schema } from '../api-document'
import { isRecord, textsOf } from '../connection'

/** The fields of a JSON Schema, one per line. A nested object opens when it is pressed. */
export function SchemaTree({
  document,
  schema,
}: {
  readonly document: OpenAPIDocument
  readonly schema: Schema
}): ReactElement {
  const fields = fieldsOf(document, schema)
  if (fields.length === 0)
    return (
      <p className="owd-schema-type">
        <code>{typeOf(document, schema)}</code>
      </p>
    )
  return (
    <ul className="owd-schema">
      {fields.map((field) => (
        <li key={field.name}>
          <Field document={document} field={field} />
        </li>
      ))}
    </ul>
  )
}

interface FieldInfo {
  readonly name: string
  readonly schema: Schema
  readonly isRequired: boolean
}

/** Children draw only while it is open, so a schema that contains itself never runs away. */
function Field({
  document,
  field,
}: {
  readonly document: OpenAPIDocument
  readonly field: FieldInfo
}): ReactElement {
  const [isOpen, setOpen] = useState(false)
  const { name, schema, isRequired } = field
  const target = follow(document, schema)
  const description = [schema.description, target?.description].find(
    (words) => typeof words === 'string',
  )
  const line = (
    <>
      <code>{name}</code>
      <span className="owd-schema-type">
        {typeOf(document, schema)}
        {!isRequired && ', optional'}
      </span>
      {typeof description === 'string' && <small>{description}</small>}
    </>
  )
  if (fieldsOf(document, schema).length === 0) return <div className="owd-field">{line}</div>
  return (
    <details open={isOpen} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="owd-field">
        {line}
        <Icon name="fold" />
      </summary>
      {isOpen && <SchemaTree document={document} schema={schema} />}
    </details>
  )
}

/** The properties of an object, of the items of a list, or each option of a choice. */
function fieldsOf(document: OpenAPIDocument, given: Schema): readonly FieldInfo[] {
  const schema = follow(document, given)
  if (schema === undefined) return []
  if (isRecord(schema.properties)) {
    const required = textsOf(schema.required)
    return Object.entries(schema.properties).map(([name, property]) => ({
      name,
      schema: isRecord(property) ? property : {},
      isRequired: required.includes(name),
    }))
  }
  if (isRecord(schema.items)) return fieldsOf(document, schema.items)
  return choicesOf(schema).flatMap((choice, index) =>
    follow(document, choice)?.type === 'object' || choice.$ref !== undefined
      ? [{ name: nameOf(choice) ?? `Option ${index + 1}`, schema: choice, isRequired: true }]
      : [],
  )
}

function choicesOf(schema: Schema): readonly Schema[] {
  const choices = [schema.oneOf, schema.anyOf, schema.allOf].find(Array.isArray)
  return (choices ?? []).filter(isRecord)
}

const nameOf = (schema: Schema): string | undefined =>
  typeof schema.$ref === 'string' ? schema.$ref.split('/').at(-1) : undefined

/** The type in the words of TypeScript: `string[]`, `"a" | "b"`, `integer or null`. */
function typeOf(document: OpenAPIDocument, given: Schema): string {
  const schema = follow(document, given)
  if (schema === undefined) return nameOf(given) ?? 'unknown'
  if (Array.isArray(schema.enum)) return schema.enum.map((one) => JSON.stringify(one)).join(' | ')
  if (schema.const !== undefined) return JSON.stringify(schema.const)
  if (isRecord(schema.items)) return `${typeOf(document, schema.items)}[]`
  const type = Array.isArray(schema.type) ? textsOf(schema.type).join(' or ') : schema.type
  if (typeof type === 'string')
    return typeof schema.format === 'string' ? `${type} (${schema.format})` : type
  const choices = choicesOf(schema)
  return choices.length === 0
    ? 'any value'
    : [...new Set(choices.map((choice) => typeOf(document, choice)))].join(' or ')
}
