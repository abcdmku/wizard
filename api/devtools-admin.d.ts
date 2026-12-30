import { CSSProperties, ReactElement, ReactNode } from "react";
import { OpenAPIDocument } from "@openwizard/http";
import "@openwizard/core";
import "@openwizard/core/inspect";
//#region src/types.d.ts
/**
 * Colour scheme of the devtools: `'system'` follows `prefers-color-scheme`, the others force it
 * (`data-theme` on the root element; every colour is a `--owd-*` CSS variable).
 * @public
 */
type DevtoolsTheme = 'light' | 'dark' | 'system';
//#endregion
//#region src/admin/connection.d.ts
/** How the admin screens reach an API. @public */
interface AdminConnection {
  /** Headers of every request, such as `authorization`. A function is called per request. */
  readonly headers?: HeadersInit | (() => HeadersInit | PromiseLike<HeadersInit>);
  /** The fetch to call. Defaults to `globalThis.fetch`. Pass `app.fetch` to test in-process. */
  readonly fetch?: (request: Request) => Promise<Response>;
  /** What the paths of the API start with. Defaults to the origin of the page. */
  readonly baseUrl?: string;
}
//#endregion
//#region src/admin/Admin.d.ts
/** A screen of `<Admin>`. @public */
type AdminScreen = 'tenants' | 'webhooks' | 'endpoints' | 'scopes';
/** `<Admin>` props. Only `document` is required. @public */
interface AdminProps extends AdminConnection {
  /**
   * What `openAPI({ title, version })` of `createHTTP` or `combineHTTP` returns, or the URL that
   * serves it as JSON.
   */
  readonly document: OpenAPIDocument | string;
  /**
   * The scopes of the signed-in caller. Buttons that need another scope are disabled, and the
   * scope screen starts with these. Without it every button is enabled and the API decides.
   */
  readonly scopes?: readonly string[];
  /** Hold the open screen in your app, for example in the URL. */
  readonly screen?: AdminScreen;
  readonly onScreenChange?: (screen: AdminScreen) => void;
  /** Your own controls at the end of the header, such as the account menu. */
  readonly actions?: ReactNode;
  readonly theme?: DevtoolsTheme;
  readonly className?: string;
  readonly style?: CSSProperties;
}
/**
 * Admin screens for the API that `@openwizard/http` generates. Tenants onboards the systems that
 * call it, and is there when the API has the routes of `createTenants`. Webhooks manages who
 * receives which events. Endpoints explains every route. Scopes shows what a set of scopes opens.
 * It reads the OpenAPI document, so a route you add appears here without more code.
 * @public
 */
declare function Admin(props: AdminProps): ReactElement;
//#endregion
//#region src/admin/endpoints/EndpointExplorer.d.ts
/** `<EndpointExplorer>` props. @public */
interface EndpointExplorerProps {
  /** What `openAPI({ title, version })` of `createHTTP` or `combineHTTP` returns. */
  readonly document: OpenAPIDocument;
  /** What the paths start with in a copied command. Defaults to the origin of the page. */
  readonly baseUrl?: string;
  readonly theme?: DevtoolsTheme;
  readonly className?: string;
  readonly style?: CSSProperties;
}
/**
 * Read an API without leaving the page: what each route takes and answers, the scopes it needs,
 * the signed webhooks the API receives and the ones it sends.
 * @public
 */
declare function EndpointExplorer(props: EndpointExplorerProps): ReactElement;
//#endregion
//#region src/admin/scopes/ScopeExplorer.d.ts
/** `<ScopeExplorer>` props. It keeps the chosen scopes itself unless you pass `selected`. @public */
interface ScopeExplorerProps {
  /** What `openAPI({ title, version })` of `createHTTP` or `combineHTTP` returns. */
  readonly document: OpenAPIDocument;
  readonly selected?: readonly string[];
  /** The scopes chosen at first, such as those of the signed-in caller. */
  readonly defaultSelected?: readonly string[];
  readonly onSelectedChange?: (scopes: readonly string[]) => void;
  readonly theme?: DevtoolsTheme;
  readonly className?: string;
  readonly style?: CSSProperties;
}
/**
 * Choose scopes and see which routes they open. Use it to decide what to grant a new client: the
 * copy button puts the chosen scopes in the clipboard, separated by spaces as OAuth expects.
 * It grants nothing. `<TenantManager>` gives scopes to a service, or your `verify` function does.
 * @public
 */
declare function ScopeExplorer(props: ScopeExplorerProps): ReactElement;
//#endregion
//#region src/admin/tenants/TenantManager.d.ts
/** `<TenantManager>` props. @public */
interface TenantManagerProps extends AdminConnection {
  /** What `openAPI({ title, version })` returns, with the routes of `createTenants` in it. */
  readonly document: OpenAPIDocument;
  /** `false` disables every button that changes something. Default `true`. */
  readonly canWrite?: boolean;
  readonly theme?: DevtoolsTheme;
  readonly className?: string;
  readonly style?: CSSProperties;
}
/**
 * Onboard the systems that call your API. A guide creates a tenant, adds a service with the scopes
 * it needs and issues its first key. After that you change scopes, replace keys, and suspend a
 * service or a whole tenant. It needs `createTenants` of `@openwizard/http` in the API.
 * @public
 */
declare function TenantManager(props: TenantManagerProps): ReactElement;
//#endregion
//#region src/admin/webhooks/WebhookManager.d.ts
/** `<WebhookManager>` props. The API decides whose subscriptions these are, from `headers`. @public */
interface WebhookManagerProps extends AdminConnection {
  /** Where the management routes are, such as `/subscriptions/orders`. */
  readonly path: string;
  /** The public event names a reader can subscribe to. */
  readonly events: readonly string[];
  /** `false` disables every button that changes something. Default `true`. */
  readonly canWrite?: boolean;
  readonly theme?: DevtoolsTheme;
  readonly className?: string;
  readonly style?: CSSProperties;
}
/**
 * Manage the webhooks of `createWebhookSubscriptions`: create a subscription, change its endpoint
 * and events, pause or delete it, replace its secret, read its deliveries and retry failed ones.
 * @public
 */
declare function WebhookManager(props: WebhookManagerProps): ReactElement;
//#endregion
export { Admin, type AdminConnection, type AdminProps, type AdminScreen, EndpointExplorer, type EndpointExplorerProps, ScopeExplorer, type ScopeExplorerProps, TenantManager, type TenantManagerProps, WebhookManager, type WebhookManagerProps };
//# sourceMappingURL=admin.d.ts.map