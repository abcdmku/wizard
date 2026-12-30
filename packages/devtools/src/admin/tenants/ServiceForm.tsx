import type { TenantService } from '@openwizard/http'
import { type ReactElement, useState } from 'react'
import { Field, Form } from '../actions'
import { isOpen, type Operation, type Scope } from '../api-document'
import { Card } from '../parts'
import { Route, routes } from '../scopes/Route'
import type { ServiceInput } from './tenant-api'

/** What a service is called and may do, beside the routes its scopes open. */
export function ServiceForm({
  service,
  scopes,
  operations,
  cancel,
  onSave,
  onCancel,
}: {
  /** Absent for a new one. */
  readonly service?: TenantService
  /** The scopes a service can be given. */
  readonly scopes: readonly Scope[]
  /** The routes those scopes can open. */
  readonly operations: readonly Operation[]
  readonly cancel?: string
  readonly onSave: (input: ServiceInput) => Promise<unknown>
  readonly onCancel: () => void
}): ReactElement {
  const [name, setName] = useState(service?.name ?? '')
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set(service?.scopes))
  const open = operations.filter((one) => isOpen(one, chosen))
  // A scope that no route needs any more stays visible, so a reader can take it away.
  const old = (service?.scopes ?? []).filter((name) => !scopes.some((one) => one.name === name))
  const all = [
    ...scopes,
    ...old.map((one) => ({ name: one, description: 'No route needs it', operations: [] })),
  ]
  const choose = (scope: string, isChosen: boolean) => {
    const next = new Set(chosen)
    if (isChosen) next.add(scope)
    else next.delete(scope)
    setChosen(next)
  }
  return (
    <div className="owd-stack">
      <Form
        title={service === undefined ? 'Service' : `Edit ${service.name}`}
        submit={service === undefined ? 'Add the service' : 'Save'}
        {...(cancel === undefined ? {} : { cancel })}
        onSave={() => {
          if (chosen.size === 0) throw new Error('Choose at least one scope.')
          return onSave({ name, scopes: [...chosen] })
        }}
        onCancel={onCancel}
      >
        <Field
          label="Name"
          help="The system that calls this API. Each one gets its own keys."
          required
          maxLength={100}
          placeholder="Web shop"
          value={name}
          onChange={setName}
        />
        <fieldset>
          <legend>Scopes</legend>
          {all.map((scope) => (
            <label key={scope.name} className="owd-check">
              <input
                type="checkbox"
                checked={chosen.has(scope.name)}
                onChange={(event) => choose(scope.name, event.target.checked)}
              />
              <code>{scope.name}</code>
              <small>{scope.description || routes(scope.operations.length)}</small>
            </label>
          ))}
        </fieldset>
      </Form>
      <Card
        title={
          <h3 role="status">
            Opens {open.length} of {routes(operations.length)}
          </h3>
        }
      >
        <ul className="owd-list">
          {open.map((one) => (
            <Route key={one.key} operation={one} granted={chosen} />
          ))}
          {open.length === 0 && <li className="owd-empty">Choose a scope to see its routes.</li>}
        </ul>
      </Card>
    </div>
  )
}
