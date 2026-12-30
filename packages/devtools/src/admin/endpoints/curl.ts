import type { Operation } from '../api-document'
import { urlOf } from '../connection'

/** A command to start from. Its values are names in braces, and it holds no credential. */
export function curlOf(operation: Operation, baseUrl: string | undefined): string {
  const lines = [`curl ${quote(readable(urlOf(operation.path, baseUrl)))}`]
  if (operation.method !== 'GET') lines.push(`-X ${operation.method}`)
  if (operation.scopes.length > 0) lines.push(`-H ${quote('authorization: Bearer {token}')}`)
  for (const parameter of operation.parameters) {
    if (parameter.in === 'header' && parameter.isRequired)
      lines.push(`-H ${quote(`${parameter.name}: {${parameter.name}}`)}`)
  }
  if (operation.body !== undefined)
    lines.push(`-H ${quote('content-type: application/json')}`, `-d ${quote('{}')}`)
  return lines.join(' \\\n  ')
}

/** `URL` encodes the braces of a path parameter. */
const readable = (url: string) => url.replaceAll('%7B', '{').replaceAll('%7D', '}')
const quote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`
