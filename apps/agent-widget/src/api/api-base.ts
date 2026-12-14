/**
 * The widget's configuration. The API injects it into the page as `window.__CONFIG__` when it
 * serves the widget (`apps/api/src/domains/public-chat/widget-app/widget-app.middleware.ts`). Without it (`vite
 * dev`, Storybook, the static build), the `VITE_*` values of the build apply.
 */
type EmbedRuntimeConfig = {
  /** Origin of the platform API. */
  apiUrl?: string
  mcpAppSandboxOrigin?: string
  /** `"false"` when the chat must not run outside a frame, as a page of its own. */
  isPublicPageEnabled?: string
}

declare global {
  interface Window {
    __CONFIG__?: EmbedRuntimeConfig
  }
}

const injected: EmbedRuntimeConfig =
  (typeof window === "undefined" ? undefined : window.__CONFIG__) ?? {}

/** Base URL of the platform API the widget talks to, without a trailing slash. */
export const API_BASE =
  injected.apiUrl ?? (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:3000"

/**
 * The origin that serves the sandbox of MCP App cards, such as
 * `https://{label}.staging.bayes-usercontent.org`: `{label}` stands for a label of the card's MCP
 * server. Unset or empty, a card runs in a frame with an opaque origin that the widget writes.
 */
export const MCP_APP_SANDBOX_ORIGIN =
  injected.mcpAppSandboxOrigin ??
  (import.meta.env.VITE_MCP_APP_SANDBOX_ORIGIN as string | undefined)

/**
 * Whether this page may show the chat where it runs. Inside a frame, always: the browser already
 * checked the framing site. As a page of its own, only when the public page is on. The API
 * refuses that page itself when the browser says how the page is opened (`Sec-Fetch-Dest`); this
 * covers the browsers that do not.
 */
export function isChatAllowedHere(
  isFramed: boolean = window.self !== window.top,
  config: EmbedRuntimeConfig = injected,
): boolean {
  return isFramed || config.isPublicPageEnabled !== "false"
}

/** Absolute URL of a path on the API origin (`/public/v1/...`). */
export const apiUrl = (path: string) => `${API_BASE}${path}`

/** Absolute URL of a path relative to the private API (`/organizations/.../file`), served under `/api`. */
export const privateApiUrl = (path: string) => `${API_BASE}/api${path}`
