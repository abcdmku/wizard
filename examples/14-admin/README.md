# Example 14: admin screens

Manage the webhooks of an API, read its endpoints and see what each scope opens.

```sh
pnpm --filter example-14-admin dev
pnpm --filter example-14-admin check
```

The API runs in the browser, so there is no server to start. `Admin` calls it through `fetch={api.fetch}`. Leave `fetch` out to call an API over the network.

Try these:

- Open the subscriber that refuses its deliveries. The API disabled it and says why. Press **Resume**, then **Retry**.
- Create a subscription. Its signing secret is shown once.
- Under **Scopes**, choose what a new client should get, then copy the list.
- Switch to **Support**. Its token has no write scope, so the buttons are disabled.

| File | Contents |
|---|---|
| `src/fulfilment.ts` | The wizard behind the API |
| `src/api.ts` | The routes, the outgoing webhooks and two demo tokens |
| `src/App.tsx` | The page, with `<Admin document={document} />` |
