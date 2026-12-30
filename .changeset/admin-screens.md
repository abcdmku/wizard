---
'@openwizard/devtools': minor
---

`@openwizard/devtools/admin` adds React screens for the API that `@openwizard/http` generates. They read its OpenAPI document, so they need no other setup.

- **Webhooks** creates, edits, pauses and deletes subscriptions, replaces a signing secret, lists the deliveries of each endpoint and retries failed ones.
- **Endpoints** shows what every route takes and answers, the scopes it needs, and the signed webhooks the API receives and sends.
- **Scopes** shows which routes a set of scopes opens.

`<Admin document="/openapi.json" headers={headers} />` has all three. `WebhookManager`, `EndpointExplorer` and `ScopeExplorer` are its parts. `@openwizard/http` is an optional peer dependency. An app that only uses the devtools panel does not need it.
