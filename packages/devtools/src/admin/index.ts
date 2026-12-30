/**
 * `@openwizard/devtools/admin`: screens to run the API that `@openwizard/http` generates.
 * `<Admin>` has them all. `<TenantManager>`, `<WebhookManager>`, `<EndpointExplorer>` and
 * `<ScopeExplorer>` are its parts. Import `@openwizard/devtools/style.css` once for the styles.
 *
 * @packageDocumentation
 */

export { Admin, type AdminProps, type AdminScreen } from './Admin'
export type { AdminConnection } from './connection'
export { EndpointExplorer, type EndpointExplorerProps } from './endpoints/EndpointExplorer'
export { ScopeExplorer, type ScopeExplorerProps } from './scopes/ScopeExplorer'
export { TenantManager, type TenantManagerProps } from './tenants/TenantManager'
export { WebhookManager, type WebhookManagerProps } from './webhooks/WebhookManager'
