import { Admin } from '@openwizard/devtools/admin'
import '@openwizard/devtools/style.css'

/** `token` is the access token of the person who is signed in. */
export function Operations({ token }: { token: string }) {
  return <Admin document="/openapi.json" headers={{ authorization: `Bearer ${token}` }} />
}
