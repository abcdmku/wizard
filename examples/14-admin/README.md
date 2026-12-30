# Example 14: admin screens

Onboard the tenants of an API, manage its webhooks, read its endpoints and see what each scope opens.

```sh
pnpm --filter example-14-admin dev
pnpm --filter example-14-admin check
```

The API runs in the browser, so there is no server to start. `Admin` calls it through `fetch={api.fetch}`. Leave `fetch` out to call an API over the network.

Try these:

- Press **Onboard a tenant**. Name it, choose scopes for its service and issue a key. The key is shown once.
- Suspend **Acme**. Every key of its services stops working until you resume it.
- Open the subscriber that refuses its deliveries. The API disabled it and says why. Press **Resume**, then **Retry**.
- Create a subscription. Its signing secret is shown once.
- Under **Scopes**, choose a set of scopes and see which routes it opens.
- Switch to **Support**. That person has no write scope, so the buttons are disabled.

| File | Contents |
|---|---|
| `src/fulfilment.ts` | The wizard behind the API |
| `src/api.ts` | The routes, the outgoing webhooks, the tenants and two people who sign in |
| `src/App.tsx` | The page, with `<Admin document={document} />` |
