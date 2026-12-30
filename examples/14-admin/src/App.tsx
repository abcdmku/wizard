import { Admin } from '@openwizard/devtools/admin'
import { useState } from 'react'
import { api, document, type Role, SCOPES } from './api'

export function App() {
  const [role, setRole] = useState<Role>('admin')
  return (
    <Admin
      key={role}
      document={document}
      fetch={api.fetch}
      headers={{ authorization: `Bearer ${role}` }}
      scopes={SCOPES[role]}
      actions={
        <select
          aria-label="Signed in as"
          value={role}
          onChange={(event) => setRole(event.target.value as Role)}
        >
          <option value="admin">Admin</option>
          <option value="support">Support, read only</option>
        </select>
      }
    />
  )
}
