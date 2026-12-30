import type { OpenAPIDocument } from '@openwizard/http'
import type { ReactElement, ReactNode } from 'react'
import { Icon } from '../../ui/Icon'
import { CopyButton } from '../../ui/IconButton'
import type { Operation, OperationKind } from '../api-document'
import { Card, Codes, Fact } from '../parts'
import { curlOf } from './curl'
import { SchemaTree } from './SchemaTree'

/** Who starts it, in a sentence. */
const ROLE: { readonly [K in OperationKind]: string } = {
  request: 'A client calls it.',
  receives: 'Another system calls it with a signed webhook.',
  sends: 'This API calls each endpoint that subscribed to it, signed.',
}
const NO_SCOPE: { readonly [K in OperationKind]: string } = {
  request: 'None',
  receives: 'None. The signature proves the sender',
  sends: 'None. The signature proves the sender',
}

export function OperationDetail({
  document,
  operation,
  baseUrl,
}: {
  readonly document: OpenAPIDocument
  readonly operation: Operation
  readonly baseUrl: string | undefined
}): ReactElement {
  const { kind, method, path, parameters, body, responses } = operation
  return (
    <article className="owd-detail" aria-label={operation.summary}>
      <Card title={<h3>{operation.summary}</h3>}>
        <p className="owd-path">
          <code>{kind === 'sends' ? path : `${method} ${path}`}</code>
          {kind !== 'sends' && (
            <CopyButton label="Copy as curl" text={() => curlOf(operation, baseUrl)} />
          )}
        </p>
        <p>{operation.description}</p>
        <dl className="owd-facts">
          <Fact name="Used by">{ROLE[kind]}</Fact>
          <Fact name="Scopes">
            <Codes items={operation.scopes} empty={NO_SCOPE[kind]} />
          </Fact>
        </dl>
        {parameters.length > 0 && (
          <Part name="Parameters">
            <SchemaTree
              document={document}
              schema={{
                properties: Object.fromEntries(
                  parameters.map(({ name, in: place, schema, description }) => [
                    name,
                    { ...schema, description: `In the ${place}. ${description}`.trim() },
                  ]),
                ),
                required: parameters.filter((one) => one.isRequired).map((one) => one.name),
              }}
            />
          </Part>
        )}
        {body !== undefined && (
          <Part name="Body">
            <SchemaTree document={document} schema={body} />
          </Part>
        )}
        <Part name={kind === 'sends' ? 'Expected answers' : 'Answers'}>
          <ul className="owd-schema">
            {responses.map((answer) => (
              <li key={answer.status}>
                {answer.body === undefined ? (
                  <div className="owd-field">
                    <code>{answer.status}</code>
                    <span>{answer.description}</span>
                  </div>
                ) : (
                  <details>
                    <summary className="owd-field">
                      <code>{answer.status}</code>
                      <span>{answer.description}</span>
                      <Icon name="fold" />
                    </summary>
                    <SchemaTree document={document} schema={answer.body} />
                  </details>
                )}
              </li>
            ))}
          </ul>
        </Part>
      </Card>
    </article>
  )
}

const Part = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <section aria-label={name}>
    <h4>{name}</h4>
    {children}
  </section>
)
