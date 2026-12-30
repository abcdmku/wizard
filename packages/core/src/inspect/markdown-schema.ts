/**
 * JSON Schema summaries for `toMarkdown`: one short type expression, or a list of an object's
 * fields. Reads the common draft 2020-12 keywords and prints anything else as `unknown`.
 * @internal
 */

import { isRecord } from '../record'
import { prose } from './markdown-text'
import type { JSONSchema } from './types'

export interface Field {
  /** Empty for a schema that is not an object. */
  readonly name: string
  readonly type: string
  readonly required: boolean
  readonly description: string
}

/** The fields of an object schema, or one unnamed field for any other schema. */
export function fieldsOf(schema: JSONSchema): Field[] {
  const required = new Set(Array.isArray(schema.required) ? schema.required : [])
  if (schema.type !== 'object' || !isRecord(schema.properties))
    return [{ name: '', type: describeSchema(schema), required: true, description: '' }]
  return Object.entries(schema.properties).map(([name, field]) => ({
    name,
    type: describeSchema(field),
    required: required.has(name),
    description:
      isRecord(field) && typeof field.description === 'string' ? prose(field.description) : '',
  }))
}

/** A short type expression such as `string`, `number[]`, `{ id: string, total?: number }` or `"a" | "b"`. */
export function describeSchema(schema: unknown): string {
  if (!isRecord(schema)) return 'unknown'
  const { type, format } = schema
  if ('const' in schema) return JSON.stringify(schema.const)
  if (Array.isArray(schema.enum))
    return schema.enum.map((value) => JSON.stringify(value)).join(' | ')
  const options = schema.anyOf ?? schema.oneOf
  if (Array.isArray(options)) return options.map(describeSchema).join(' | ')
  if (Array.isArray(type)) return type.filter((t) => typeof t === 'string').join(' | ')
  if (type === 'array') {
    const item = describeSchema(schema.items)
    return item.includes(' | ') ? `(${item})[]` : `${item}[]`
  }
  if (type === 'object' && isRecord(schema.properties)) {
    const names = fieldsOf(schema).map((f) => `${f.name}${f.required ? '' : '?'}: ${f.type}`)
    return names.length ? `{ ${names.join(', ')} }` : '{}'
  }
  if (typeof type !== 'string') return 'unknown'
  return typeof format === 'string' ? `${type} (${format})` : type
}
