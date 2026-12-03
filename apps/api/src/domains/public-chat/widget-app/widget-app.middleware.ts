import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import type { EmbedIntegrationMode } from "@bayes-platform/api-contracts"
import { Logger } from "@nestjs/common"
import type { NestExpressApplication } from "@nestjs/platform-express"
import type { NextFunction, Request, Response } from "express"
import { serializeForInlineScript } from "@/common/web-app/web-app-html"
import { isReservedPath } from "@/config/api-prefix"
import { parseAllowedOrigins } from "../agent-embed-configs/allowed-origins"
import { getAgentWidgetAppUrls } from "./widget-app-urls"

const logger = new Logger("AgentWidgetApp")

/**
 * The chat widget (apps/agent-widget) served by the API on a host of its own, from the
 * `app-runtime` image: the launcher script partner pages load, the page the launcher puts in a
 * frame (also the public page, opened as a tab), and their assets.
 *
 * Enabled when AGENT_WIDGET_APP_DIST_DIR points to a built `apps/agent-widget/dist` folder that also holds
 * `launcher.js`, and WEB_AGENT_WIDGET_URL names the widget's host. That host must not be the
 * Studio's (APP_PUBLIC_URL, or the first entry of FRONTEND_URL): a browser then keeps the two
 * apart, so a flaw in the widget cannot reach a Studio session. The hosts of
 * WEB_AGENT_WIDGET_EXTRA_URLS get the same widget, under the same rule.
 */
export type AgentWidgetAppSettings = {
  distDir: string
  indexHtmlPath: string
  /**
   * Host names of the widget, lowercase: only requests to them get the widget. The first is the
   * host of WEB_AGENT_WIDGET_URL, the others those of WEB_AGENT_WIDGET_EXTRA_URLS.
   */
  hostnames: string[]
  /** What the widget page reads as `window.__CONFIG__` (apps/agent-widget/src/api/api-base.ts). */
  runtimeConfig: Record<string, string>
}

export function getAgentWidgetAppSettings(
  env: NodeJS.ProcessEnv = process.env,
): AgentWidgetAppSettings | null {
  const distDir = env.AGENT_WIDGET_APP_DIST_DIR?.trim()
  if (!distDir) return null
  const indexHtmlPath = join(distDir, "index.html")
  if (!existsSync(indexHtmlPath) || !existsSync(join(distDir, LAUNCHER_FILE))) return null
  const [hostname, ...extraHostnames] = getAgentWidgetAppUrls(env).map((url) => url.hostname)
  if (!hostname) {
    logger.warn(
      "AGENT_WIDGET_APP_DIST_DIR is set without WEB_AGENT_WIDGET_URL: the widget is not served",
    )
    return null
  }
  // The Studio's own URL, as the links of emails take it. The other entries of FRONTEND_URL are
  // origins allowed to call the private API, and the widget's may be one of them.
  const studioHostname = toHostname(env.APP_PUBLIC_URL ?? env.FRONTEND_URL?.split(",")[0])
  if (studioHostname === hostname) {
    logger.error(
      `WEB_AGENT_WIDGET_URL is on a host of the Studio (${hostname}): the widget needs a host of its own and is not served`,
    )
    return null
  }
  if (studioHostname && extraHostnames.includes(studioHostname)) {
    logger.error(
      `WEB_AGENT_WIDGET_EXTRA_URLS names a host of the Studio (${studioHostname}): the widget is not served on it`,
    )
  }
  const hostnames = [
    hostname,
    ...extraHostnames.filter(
      (extraHostname) => extraHostname !== studioHostname && extraHostname !== hostname,
    ),
  ]
  const runtimeConfig: Record<string, string> = {}
  // The origin of the public API, which the widget calls from the visitor's browser.
  const apiUrl = (env.AGENT_WIDGET_API_URL ?? env.API_PUBLIC_URL)?.trim().replace(/\/+$/, "")
  if (apiUrl) runtimeConfig.apiUrl = apiUrl
  const sandboxOrigin = env.WEB_MCP_APP_SANDBOX_ORIGIN?.trim()
  if (sandboxOrigin) runtimeConfig.mcpAppSandboxOrigin = sandboxOrigin
  return { distDir, indexHtmlPath, hostnames, runtimeConfig }
}

function toHostname(url: string | undefined): string | null {
  const trimmed = url?.trim()
  if (!trimmed) return null
  const withScheme = /^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`
  return URL.canParse(withScheme) ? new URL(withScheme).hostname.toLowerCase() : null
}

/** What the widget page needs of an embed configuration. */
export type EmbedPageConfig = {
  isEnabled: boolean
  integrationMode: EmbedIntegrationMode
  allowedOrigins: string[]
  isPublicPageEnabled: boolean
}

/** Gives the configuration of an embed token, or null when no configuration has it. */
export type FindEmbedPageConfig = (embedToken: string) => Promise<EmbedPageConfig | null>

export type EmbedPageDecision =
  | { serve: false; reason: "api-mode" | "public-page-off" }
  | {
      serve: true
      /** The sites that may frame the page, or null when any site may. */
      frameAncestors: string[] | null
      /** Whether the page may run outside a frame: the page checks it too, on old browsers. */
      isPublicPageEnabled: boolean
    }

/**
 * Decides how the widget page of one embed token is served.
 *
 * - No configuration, or the integration is off: the page is served as it is. It shows by
 *   itself that the chat is not available, since the public API refuses its calls.
 * - API mode: the partner builds its own chat, so the widget page is not served at all.
 * - Widget mode: only the allowed sites may frame the page (`frame-ancestors`), any site when
 *   the list is empty. Opened outside a frame, as a tab, it is the public page: served only when
 *   the public page is on.
 *
 * `isTopLevel` comes from `Sec-Fetch-Dest: document`, which a browser sets and a page cannot
 * change. Like `frame-ancestors`, it binds browsers only.
 */
export function decideEmbedPage(
  config: EmbedPageConfig | null,
  isTopLevel: boolean,
): EmbedPageDecision {
  if (!config?.isEnabled) return { serve: true, frameAncestors: null, isPublicPageEnabled: true }
  if (config.integrationMode === "api") return { serve: false, reason: "api-mode" }
  if (isTopLevel && !config.isPublicPageEnabled) return { serve: false, reason: "public-page-off" }
  return {
    serve: true,
    frameAncestors: toFrameAncestors(config.allowedOrigins),
    isPublicPageEnabled: config.isPublicPageEnabled,
  }
}

/**
 * The stored list as `frame-ancestors` sources. An entry saved before the list was validated may
 * not be an origin: it is left out, so it can neither break the header nor widen it. A list with
 * no valid entry frames nowhere, as a list that was meant to restrict.
 */
function toFrameAncestors(allowedOrigins: string[]): string[] | null {
  if (allowedOrigins.length === 0) return null
  return allowedOrigins.flatMap((entry) => {
    const parsed = parseAllowedOrigins([entry])
    return parsed.ok ? parsed.origins : []
  })
}

const LAUNCHER_FILE = "launcher.js"
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Registers the widget ahead of the web front. A request to another host passes through
 * untouched. On each of the widget's hosts:
 * - `/launcher.js` is the script of partner pages: a short cache, so a release reaches them
 *   within minutes, and readable from any origin;
 * - `/` and `/index.html` are the widget page, served per embed token (`decideEmbedPage`), and
 *   a 404 without one;
 * - any other file of the build is served as it is, hashed assets for a year;
 * - the API's own paths (`/api`, `/public`) pass through, and everything else is a 404: the
 *   Studio never answers on this host.
 */
export function registerAgentWidgetApp(
  app: NestExpressApplication,
  settings: AgentWidgetAppSettings | null,
  findConfig: FindEmbedPageConfig,
): void {
  if (!settings) return
  logger.log(`Serving the chat widget from ${settings.distDir} on ${settings.hostnames.join(", ")}`)
  const template = readFileSync(settings.indexHtmlPath, "utf8")

  app.use((request: Request, response: Response, next: NextFunction): void => {
    const isWidgetHost = settings.hostnames.includes(request.hostname.toLowerCase())
    if (!isWidgetHost || isReservedPath(request.path)) {
      next()
      return
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.status(404).end()
      return
    }
    if (request.path === "/" || request.path === "/index.html") {
      serveWidgetPage({ request, response, settings, template, findConfig }).catch(next)
      return
    }
    response.sendFile(
      request.path,
      { root: settings.distDir, dotfiles: "deny", headers: fileHeaders(request.path) },
      (error) => {
        if (error && !response.headersSent) response.status(404).end()
      },
    )
  })
}

function fileHeaders(path: string): Record<string, string> {
  if (path === `/${LAUNCHER_FILE}`) {
    return { "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" }
  }
  return {
    "Cache-Control": path.startsWith("/assets/")
      ? "public, max-age=31536000, immutable"
      : "public, max-age=300",
  }
}

async function serveWidgetPage({
  request,
  response,
  settings,
  template,
  findConfig,
}: {
  request: Request
  response: Response
  settings: AgentWidgetAppSettings
  template: string
  findConfig: FindEmbedPageConfig
}): Promise<void> {
  // Never cached: the page depends on the token's configuration, which an admin changes live.
  response.set({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Sec-Fetch-Dest",
  })
  const embedToken = request.query.embedToken
  // Without a token the page would show its simulated chat, which is for the widget's dev server
  // and its stories: a visitor would take it for a real agent.
  if (typeof embedToken !== "string" || embedToken === "") {
    sendNotAvailable(response)
    return
  }
  const config = UUID_PATTERN.test(embedToken) ? await findConfig(embedToken) : null
  const decision = decideEmbedPage(config, request.get("sec-fetch-dest") === "document")
  if (!decision.serve) {
    sendNotAvailable(response)
    return
  }
  if (decision.frameAncestors) {
    const sources =
      decision.frameAncestors.length > 0 ? decision.frameAncestors.join(" ") : "'none'"
    response.set("Content-Security-Policy", `frame-ancestors ${sources}`)
  }
  const pageConfig = {
    ...settings.runtimeConfig,
    isPublicPageEnabled: String(decision.isPublicPageEnabled),
  }
  const script = `<script>window.__CONFIG__=${serializeForInlineScript(pageConfig)}</script>`
  response.status(200).send(template.replace("</head>", `${script}\n  </head>`))
}

function sendNotAvailable(response: Response): void {
  response
    .status(404)
    .set("Content-Security-Policy", "frame-ancestors 'none'")
    .send(NOT_AVAILABLE_PAGE)
}

const NOT_AVAILABLE_PAGE =
  '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="robots" content="noindex"><title>Not available</title></head><body><p>This chat is not available.</p></body></html>'
