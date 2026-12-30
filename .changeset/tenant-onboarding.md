---
'@openwizard/http': minor
'@openwizard/devtools': minor
---

Onboard the systems that call your API, and give each one only the scopes it needs.

- `createTenants({ store, auth, grants })` serves routes for tenants, their services and the keys of each service. The scopes on offer come from the routes in `grants`. The scopes that manage tenants cannot be given to a service.
- `createKeyScopeProvider({ store, verify? })` signs a service in by its key. A key can expire, and it is refused from the next request on when it is revoked or when its service or tenant is suspended. Only its hash is stored.
- `<Admin>` has a **Tenants** screen when the API serves these routes. A guide creates the tenant, adds the service with its scopes, issues the key and shows when the service first used it. `TenantManager` is the screen on its own.
