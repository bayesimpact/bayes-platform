import { existsSync } from "node:fs"
import { join } from "node:path"
import type { ConfigService } from "@nestjs/config"
import { PRIVATE_API_PATH } from "@/config/api-prefix"
import { parseOidcAuthorizationParams } from "@/domains/auth/oidc-config"

/**
 * The web front (apps/web) served by the API, from the `app-runtime` image.
 *
 * Enabled when WEB_APP_DIST_DIR points to a built `apps/web/dist` folder. The
 * image sets it; the plain `api-runtime` image and local development do not,
 * so the API stays API-only there.
 *
 * The SPA lives at `/`. The private API lives under `/api` and the public API
 * under `/public`, so a browser reload on a SPA route never hits an API route
 * by accident, and an unknown API path gets a 404 rather than the SPA.
 */
export type WebAppSettings = {
  distDir: string
  indexHtmlPath: string
}

export function getWebAppSettings(configService: ConfigService): WebAppSettings | null {
  return readDistSettings(configService.get<string>("WEB_APP_DIST_DIR"))
}

/**
 * The Desk (apps/desk) served by the API at `/app`, ahead of the web front, from the
 * `app-runtime` image. Enabled when DESK_APP_DIST_DIR points to a built `apps/desk/dist` folder,
 * whose files Vite built for the `/app/` base.
 */
export function getDeskAppSettings(configService: ConfigService): WebAppSettings | null {
  return readDistSettings(configService.get<string>("DESK_APP_DIST_DIR"))
}

/**
 * The Evaluation app (apps/eval) served by the API at `/eval`, ahead of the web front, from the
 * `app-runtime` image. Enabled when EVAL_APP_DIST_DIR points to a built `apps/eval/dist` folder,
 * whose files Vite built for the `/eval/` base.
 */
export function getEvalAppSettings(configService: ConfigService): WebAppSettings | null {
  return readDistSettings(configService.get<string>("EVAL_APP_DIST_DIR"))
}

/**
 * The Studio (apps/studio), called the playground, served by the API at `/playground`, ahead of
 * the web front, from the `app-runtime` image. Enabled when STUDIO_APP_DIST_DIR points to a built
 * `apps/studio/dist` folder, whose files Vite built for the `/playground/` base.
 */
export function getStudioAppSettings(configService: ConfigService): WebAppSettings | null {
  return readDistSettings(configService.get<string>("STUDIO_APP_DIST_DIR"))
}

function readDistSettings(rawDistDir: string | undefined): WebAppSettings | null {
  const distDir = rawDistDir?.trim()
  if (!distDir) return null
  const indexHtmlPath = join(distDir, "index.html")
  if (!existsSync(indexHtmlPath)) return null
  return { distDir, indexHtmlPath }
}

/**
 * Runtime configuration handed to the browser as `window.__CONFIG__`.
 * Keys match `RuntimeConfig` in apps/web/src/config/runtime-config.ts. The Desk,
 * the Evaluation app and the Studio get the same one and read their own keys
 * (`src/app/config.ts` of apps/desk, apps/eval and apps/studio).
 * Public by construction: never put a secret here.
 */
export type WebAppRuntimeConfig = Record<string, string>

const ENV_TO_CONFIG_KEY: Record<string, string> = {
  WEB_API_URL: "apiUrl",
  WEB_API_TIMEOUT_MS: "apiTimeoutMs",
  WEB_APP_TITLE: "appTitle",
  // The former name of WEB_AGENT_WIDGET_URL, still read. The entry after it wins when both are set.
  WEB_AGENT_EMBED_URL: "agentWidgetUrl",
  WEB_AGENT_WIDGET_URL: "agentWidgetUrl",
  WEB_HELP_CENTER_URL: "helpCenterUrl",
  WEB_HELP_AGENT_EMBED_TOKEN: "helpAgentEmbedToken",
  WEB_HELP_AGENT_EMBED_COLOR: "helpAgentEmbedColor",
  WEB_HELP_AGENT_EMBED_HINT: "helpAgentEmbedHint",
  // The origin that serves the sandbox of MCP App cards, with `{label}` for the card's MCP
  // server: the web front and the Desk both read it.
  WEB_MCP_APP_SANDBOX_ORIGIN: "mcpAppSandboxOrigin",
  WEB_OIDC_AUTHORITY: "oidcAuthority",
  WEB_OIDC_CLIENT_ID: "oidcClientId",
  WEB_OIDC_AUDIENCE: "oidcAudience",
  WEB_OIDC_SCOPE: "oidcScope",
  // Set for the whole process, not for the web front only: the deployed image
  // tag (Helm) and the commit it was built from (image build argument).
  APP_VERSION: "appVersion",
  GIT_SHA: "gitSha",
}

/**
 * Builds the browser configuration from the environment.
 *
 * Defaults keep the Helm values short: the API URL is `/api` on the page
 * origin (same image, same host; the SPA resolves it against its origin), and
 * the OIDC provider and audience are those the API already validates tokens
 * against. The SPA client id has no API-side counterpart (it is a public
 * client of its own), so WEB_OIDC_CLIENT_ID is always required.
 */
export function buildWebAppRuntimeConfig(configService: ConfigService): WebAppRuntimeConfig {
  const config: WebAppRuntimeConfig = {
    apiUrl: PRIVATE_API_PATH,
    oidcAuthority: configService.get<string>("OIDC_ISSUER_URL") ?? "",
    oidcAudience: configService.get<string>("OIDC_AUDIENCE") ?? "",
  }
  for (const [envName, configKey] of Object.entries(ENV_TO_CONFIG_KEY)) {
    const value = configService.get<string>(envName)
    if (value !== undefined) config[configKey] = value
  }
  // Validated here, at boot, so a malformed value fails the start instead of the login.
  const authorizationParams = parseOidcAuthorizationParams(
    configService.get<string>("WEB_OIDC_AUTHORIZATION_PARAMS") ??
      configService.get<string>("OIDC_AUTHORIZATION_PARAMS"),
  )
  if (Object.keys(authorizationParams).length > 0) {
    config.oidcAuthorizationParams = JSON.stringify(authorizationParams)
  }
  return config
}
