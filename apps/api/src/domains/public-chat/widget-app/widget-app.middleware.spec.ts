import { randomUUID } from "node:crypto"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Controller, Get } from "@nestjs/common"
import type { NestExpressApplication } from "@nestjs/platform-express"
import { Test } from "@nestjs/testing"
import request from "supertest"
import { registerWebApp } from "@/common/web-app/web-app.middleware"
import { getWebAppSettings } from "@/common/web-app/web-app-config"
import { configureGlobalPrefix } from "@/config/api-prefix"
import { AppConfig } from "@/config/app-config"
import {
  decideEmbedPage,
  type EmbedPageConfig,
  getAgentWidgetAppSettings,
  registerAgentWidgetApp,
} from "./widget-app.middleware"

@Controller("public/ping")
class PublicPingController {
  @Get()
  ping(): { publicPong: true } {
    return { publicPong: true }
  }
}

const EMBED_HOST = "embed.platform.test"
const FORMER_EMBED_HOST = "former-embed.platform.test"
const STUDIO_HOST = "platform.test"

function buildEmbedDist(): string {
  const distDir = mkdtempSync(join(tmpdir(), "agent-widget-app-dist-"))
  mkdirSync(join(distDir, "assets"))
  writeFileSync(
    join(distDir, "index.html"),
    "<html><head><title>Chat</title></head><body>widget page</body></html>",
  )
  writeFileSync(join(distDir, "launcher.js"), "console.log('launcher')")
  writeFileSync(join(distDir, "assets", "index-abc123.js"), "console.log(1)")
  return distDir
}

function buildStudioDist(): string {
  const distDir = mkdtempSync(join(tmpdir(), "web-app-dist-"))
  writeFileSync(
    join(distDir, "index.html"),
    "<html><head><title>Studio</title></head><body>studio entry</body></html>",
  )
  return distDir
}

const widgetConfig = (overrides: Partial<EmbedPageConfig> = {}): EmbedPageConfig => ({
  isEnabled: true,
  integrationMode: "widget",
  allowedOrigins: [],
  isPublicPageEnabled: false,
  ...overrides,
})

describe("getAgentWidgetAppSettings", () => {
  const distDir = buildEmbedDist()
  const env = {
    AGENT_WIDGET_APP_DIST_DIR: distDir,
    WEB_AGENT_WIDGET_URL: `https://${EMBED_HOST}`,
    FRONTEND_URL: `https://${STUDIO_HOST}`,
  }

  it("reads the host of the widget and its browser configuration", () => {
    const settings = getAgentWidgetAppSettings({
      ...env,
      AGENT_WIDGET_API_URL: "https://api.platform.test/",
      WEB_MCP_APP_SANDBOX_ORIGIN: "https://{label}.usercontent.test",
    })
    expect(settings?.hostnames).toEqual([EMBED_HOST])
    expect(settings?.runtimeConfig).toEqual({
      apiUrl: "https://api.platform.test",
      mcpAppSandboxOrigin: "https://{label}.usercontent.test",
    })
  })

  it("falls back to API_PUBLIC_URL for the API the widget calls", () => {
    const settings = getAgentWidgetAppSettings({
      ...env,
      API_PUBLIC_URL: "https://api.platform.test",
    })
    expect(settings?.runtimeConfig).toEqual({ apiUrl: "https://api.platform.test" })
  })

  it("serves nothing without a build, without a launcher or without a host", () => {
    expect(getAgentWidgetAppSettings({ ...env, AGENT_WIDGET_APP_DIST_DIR: undefined })).toBeNull()
    expect(
      getAgentWidgetAppSettings({ ...env, AGENT_WIDGET_APP_DIST_DIR: buildStudioDist() }),
    ).toBeNull()
    expect(getAgentWidgetAppSettings({ ...env, WEB_AGENT_WIDGET_URL: undefined })).toBeNull()
  })

  it("still reads the former names of the address variables", () => {
    const settings = getAgentWidgetAppSettings({
      ...env,
      WEB_AGENT_WIDGET_URL: undefined,
      WEB_AGENT_EMBED_URL: `https://${EMBED_HOST}`,
      WEB_AGENT_EMBED_EXTRA_URLS: `https://${FORMER_EMBED_HOST}`,
    })
    expect(settings?.hostnames).toEqual([EMBED_HOST, FORMER_EMBED_HOST])
  })

  it("serves nothing when the widget would share a host with the Studio", () => {
    expect(getAgentWidgetAppSettings({ ...env, FRONTEND_URL: `https://${EMBED_HOST}` })).toBeNull()
    expect(
      getAgentWidgetAppSettings({ ...env, APP_PUBLIC_URL: `https://${EMBED_HOST}` }),
    ).toBeNull()
  })

  it("serves the widget when its origin is only allowed to call the private API", () => {
    const settings = getAgentWidgetAppSettings({
      ...env,
      FRONTEND_URL: `https://${STUDIO_HOST}, https://${EMBED_HOST}`,
    })
    expect(settings?.hostnames).toEqual([EMBED_HOST])
  })
})

describe("getAgentWidgetAppSettings with extra addresses", () => {
  const env = {
    AGENT_WIDGET_APP_DIST_DIR: buildEmbedDist(),
    WEB_AGENT_WIDGET_URL: `https://${EMBED_HOST}`,
    FRONTEND_URL: `https://${STUDIO_HOST}`,
  }

  it("serves the widget on its host first, then on each extra host, once", () => {
    const settings = getAgentWidgetAppSettings({
      ...env,
      WEB_AGENT_WIDGET_EXTRA_URLS: ` https://${FORMER_EMBED_HOST}/ , ${EMBED_HOST}, not a url, `,
    })
    expect(settings?.hostnames).toEqual([EMBED_HOST, FORMER_EMBED_HOST])
  })

  it("never serves the widget on the Studio's host, and keeps the other hosts", () => {
    const settings = getAgentWidgetAppSettings({
      ...env,
      WEB_AGENT_WIDGET_EXTRA_URLS: `https://${STUDIO_HOST},https://${FORMER_EMBED_HOST}`,
    })
    expect(settings?.hostnames).toEqual([EMBED_HOST, FORMER_EMBED_HOST])
  })

  it("serves nothing on the extra hosts without the widget's own address", () => {
    expect(
      getAgentWidgetAppSettings({
        ...env,
        WEB_AGENT_WIDGET_URL: undefined,
        WEB_AGENT_WIDGET_EXTRA_URLS: `https://${FORMER_EMBED_HOST}`,
      }),
    ).toBeNull()
  })
})

describe("decideEmbedPage", () => {
  it("serves the page as it is without a configuration or with the integration off", () => {
    const open = { serve: true, frameAncestors: null, isPublicPageEnabled: true }
    expect(decideEmbedPage(null, true)).toEqual(open)
    expect(
      decideEmbedPage(
        widgetConfig({ isEnabled: false, allowedOrigins: ["https://a.test"] }),
        false,
      ),
    ).toEqual(open)
  })

  it("does not serve the widget of an integration in API mode", () => {
    const config = widgetConfig({ integrationMode: "api", isPublicPageEnabled: true })
    expect(decideEmbedPage(config, false)).toEqual({ serve: false, reason: "api-mode" })
    expect(decideEmbedPage(config, true)).toEqual({ serve: false, reason: "api-mode" })
  })

  it("lets any site frame the widget when the list is empty, and only the listed ones otherwise", () => {
    expect(decideEmbedPage(widgetConfig(), false)).toEqual({
      serve: true,
      frameAncestors: null,
      isPublicPageEnabled: false,
    })
    expect(
      decideEmbedPage(
        widgetConfig({ allowedOrigins: ["https://a.test", "https://b.test"] }),
        false,
      ),
    ).toMatchObject({ serve: true, frameAncestors: ["https://a.test", "https://b.test"] })
  })

  it("leaves out stored entries that are not an origin, and frames nowhere when none is valid", () => {
    expect(
      decideEmbedPage(
        widgetConfig({ allowedOrigins: ["https://a.test", "a.test; script-src *", "*"] }),
        false,
      ),
    ).toMatchObject({ frameAncestors: ["https://a.test"] })
    expect(decideEmbedPage(widgetConfig({ allowedOrigins: ["*"] }), false)).toMatchObject({
      frameAncestors: [],
    })
  })

  it("serves the page outside a frame only when the public page is on", () => {
    expect(decideEmbedPage(widgetConfig(), true)).toEqual({
      serve: false,
      reason: "public-page-off",
    })
    expect(decideEmbedPage(widgetConfig({ isPublicPageEnabled: true }), true)).toMatchObject({
      serve: true,
      isPublicPageEnabled: true,
    })
  })
})

describe("registerAgentWidgetApp", () => {
  let app: NestExpressApplication
  const configs = new Map<string, EmbedPageConfig>()
  const openToken = randomUUID()
  const restrictedToken = randomUUID()
  const publicToken = randomUUID()
  const apiToken = randomUUID()

  beforeAll(async () => {
    configs.set(openToken, widgetConfig())
    configs.set(
      restrictedToken,
      widgetConfig({ allowedOrigins: ["https://a.test", "https://b.test"] }),
    )
    configs.set(publicToken, widgetConfig({ isPublicPageEnabled: true }))
    configs.set(apiToken, widgetConfig({ integrationMode: "api" }))

    const module = await Test.createTestingModule({
      controllers: [PublicPingController],
    }).compile()
    app = module.createNestApplication<NestExpressApplication>()
    configureGlobalPrefix(app)
    registerAgentWidgetApp(
      app,
      getAgentWidgetAppSettings({
        AGENT_WIDGET_APP_DIST_DIR: buildEmbedDist(),
        WEB_AGENT_WIDGET_URL: `https://${EMBED_HOST}`,
        WEB_AGENT_WIDGET_EXTRA_URLS: `https://${FORMER_EMBED_HOST}`,
        AGENT_WIDGET_API_URL: "https://api.platform.test",
      }),
      async (embedToken) => configs.get(embedToken) ?? null,
    )
    registerWebApp(
      app,
      AppConfig.fromEnvironment(),
      getWebAppSettings(AppConfig.fromValues({ WEB_APP_DIST_DIR: buildStudioDist() })),
      null,
      null,
    )
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  const onEmbedHost = (path: string) =>
    request(app.getHttpServer()).get(path).set("Host", EMBED_HOST)
  const framed = (token: string) =>
    onEmbedHost(`/index.html?embedToken=${token}&displayMode=modal`).set("Sec-Fetch-Dest", "iframe")
  const asTab = (token: string) =>
    onEmbedHost(`/index.html?embedToken=${token}&displayMode=drawer`).set(
      "Sec-Fetch-Dest",
      "document",
    )

  it("serves the launcher with a short cache, readable from any origin", async () => {
    const response = await onEmbedHost("/launcher.js")
    expect(response.status).toBe(200)
    expect(response.text).toContain("launcher")
    expect(response.headers["cache-control"]).toBe("public, max-age=300")
    expect(response.headers["access-control-allow-origin"]).toBe("*")
  })

  it("serves hashed assets for a year, and a 404 for a missing file or a path out of the build", async () => {
    const asset = await onEmbedHost("/assets/index-abc123.js")
    expect(asset.status).toBe(200)
    expect(asset.headers["cache-control"]).toBe("public, max-age=31536000, immutable")
    expect((await onEmbedHost("/assets/missing.js")).status).toBe(404)
    expect((await onEmbedHost("/..%2f..%2fetc/passwd")).status).toBe(404)
    expect((await onEmbedHost("/studio/agents")).status).toBe(404)
  })

  it("serves the widget page with its configuration and no frame restriction for an empty list", async () => {
    const response = await framed(openToken)
    expect(response.status).toBe(200)
    expect(response.text).toContain("widget page")
    expect(response.text).toContain('"apiUrl":"https://api.platform.test"')
    expect(response.text).toContain('"isPublicPageEnabled":"false"')
    expect(response.headers["cache-control"]).toBe("no-store")
    expect(response.headers["content-security-policy"]).toBeUndefined()
    expect(response.headers["x-frame-options"]).toBeUndefined()
  })

  it("lets only the allowed sites frame the widget page", async () => {
    const response = await framed(restrictedToken)
    expect(response.status).toBe(200)
    expect(response.headers["content-security-policy"]).toBe(
      "frame-ancestors https://a.test https://b.test",
    )
  })

  it("refuses the page opened as a tab unless the public page is on", async () => {
    const refused = await asTab(openToken)
    expect(refused.status).toBe(404)
    expect(refused.text).not.toContain("widget page")
    expect(refused.headers["content-security-policy"]).toBe("frame-ancestors 'none'")

    const served = await asTab(publicToken)
    expect(served.status).toBe(200)
    expect(served.text).toContain('"isPublicPageEnabled":"true"')
  })

  it("does not serve the widget of an integration in API mode", async () => {
    expect((await framed(apiToken)).status).toBe(404)
  })

  it("serves the page as it is for an unknown token or a malformed one", async () => {
    for (const path of [
      `/index.html?embedToken=${randomUUID()}`,
      "/index.html?embedToken=not-a-uuid",
    ]) {
      const response = await onEmbedHost(path).set("Sec-Fetch-Dest", "document")
      expect(response.status).toBe(200)
      expect(response.text).toContain("widget page")
      expect(response.headers["content-security-policy"]).toBeUndefined()
    }
  })

  it("does not serve the page without an embed token, framed or as a tab", async () => {
    for (const path of [
      "/",
      "/index.html",
      "/index.html?displayMode=drawer",
      "/?embedToken=",
      `/?embedToken[]=${openToken}`,
    ]) {
      for (const fetchDest of ["document", "iframe"]) {
        const response = await onEmbedHost(path).set("Sec-Fetch-Dest", fetchDest)
        expect(response.status).toBe(404)
        expect(response.text).not.toContain("widget page")
        expect(response.headers["cache-control"]).toBe("no-store")
        expect(response.headers["content-security-policy"]).toBe("frame-ancestors 'none'")
      }
    }
  })

  it("lets the API answer on the widget's host, and never the Studio", async () => {
    const api = await onEmbedHost("/public/ping")
    expect(api.status).toBe(200)
    expect(api.body).toEqual({ publicPong: true })

    const studioRoute = await onEmbedHost("/studio").accept("text/html")
    expect(studioRoute.status).toBe(404)
  })

  it("serves the same widget on an extra host, with the same checks", async () => {
    const onFormerHost = (path: string) =>
      request(app.getHttpServer()).get(path).set("Host", FORMER_EMBED_HOST)

    expect((await onFormerHost("/launcher.js")).status).toBe(200)

    const page = await onFormerHost(`/index.html?embedToken=${restrictedToken}`).set(
      "Sec-Fetch-Dest",
      "iframe",
    )
    expect(page.status).toBe(200)
    expect(page.headers["content-security-policy"]).toBe(
      "frame-ancestors https://a.test https://b.test",
    )

    const tab = await onFormerHost(`/index.html?embedToken=${openToken}`).set(
      "Sec-Fetch-Dest",
      "document",
    )
    expect(tab.status).toBe(404)
    expect((await onFormerHost("/studio").accept("text/html")).status).toBe(404)
  })

  it("leaves the Studio's host to the Studio", async () => {
    const studio = request(app.getHttpServer())
    const entry = await studio.get("/").set("Host", STUDIO_HOST).accept("text/html")
    expect(entry.status).toBe(200)
    expect(entry.text).toContain("studio entry")
    expect(entry.headers["content-security-policy"]).toBe("frame-ancestors 'self'")

    const page = await studio
      .get(`/index.html?embedToken=${openToken}`)
      .set("Host", STUDIO_HOST)
      .accept("text/html")
    expect(page.text).not.toContain("widget page")
    expect((await studio.get("/launcher.js").set("Host", STUDIO_HOST)).text).not.toContain(
      "launcher",
    )
  })
})
