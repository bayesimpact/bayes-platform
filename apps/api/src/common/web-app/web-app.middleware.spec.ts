import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Controller, Get } from "@nestjs/common"
import type { NestExpressApplication } from "@nestjs/platform-express"
import { Test } from "@nestjs/testing"
import request from "supertest"
import { configureGlobalPrefix } from "@/config/api-prefix"
import { registerWebApp } from "./web-app.middleware"
import {
  getDeskAppSettings,
  getEvalAppSettings,
  getStudioAppSettings,
  getWebAppSettings,
} from "./web-app-config"

@Controller("ping")
class PrivatePingController {
  @Get()
  ping(): { pong: true } {
    return { pong: true }
  }
}

@Controller("public/ping")
class PublicPingController {
  @Get()
  ping(): { publicPong: true } {
    return { publicPong: true }
  }
}

function buildDist(): string {
  const distDir = mkdtempSync(join(tmpdir(), "web-app-dist-"))
  mkdirSync(join(distDir, "assets"))
  mkdirSync(join(distDir, "theme"))
  writeFileSync(
    join(distDir, "index.html"),
    "<html><head><title>AgentStudio</title></head><body></body></html>",
  )
  writeFileSync(join(distDir, "assets", "index-abc123.js"), "console.log(1)")
  writeFileSync(join(distDir, "theme", "logo.svg"), "<svg></svg>")
  writeFileSync(join(distDir, "mcp-app-sandbox.html"), "<html>sandbox</html>")
  return distDir
}

function buildDeskDist(): string {
  const distDir = mkdtempSync(join(tmpdir(), "desk-app-dist-"))
  mkdirSync(join(distDir, "assets"))
  mkdirSync(join(distDir, "theme"))
  writeFileSync(
    join(distDir, "index.html"),
    "<html><head><title>Desk</title></head><body>desk entry</body></html>",
  )
  writeFileSync(join(distDir, "assets", "index-def456.js"), "console.log(2)")
  writeFileSync(join(distDir, "theme", "theme.css"), ":root {}")
  writeFileSync(join(distDir, "version.json"), '{"buildId":"build-1"}\n')
  return distDir
}

function buildEvalDist(): string {
  const distDir = mkdtempSync(join(tmpdir(), "eval-app-dist-"))
  mkdirSync(join(distDir, "assets"))
  mkdirSync(join(distDir, "theme"))
  writeFileSync(
    join(distDir, "index.html"),
    "<html><head><title>Evaluation</title></head><body>evaluation entry</body></html>",
  )
  writeFileSync(join(distDir, "assets", "index-ghi789.js"), "console.log(3)")
  writeFileSync(join(distDir, "theme", "theme.css"), ":root {}")
  writeFileSync(join(distDir, "version.json"), '{"buildId":"build-2"}\n')
  return distDir
}

function buildStudioDist(): string {
  const distDir = mkdtempSync(join(tmpdir(), "studio-app-dist-"))
  mkdirSync(join(distDir, "assets"))
  mkdirSync(join(distDir, "theme"))
  writeFileSync(
    join(distDir, "index.html"),
    "<html><head><title>Studio</title></head><body>studio entry</body></html>",
  )
  writeFileSync(join(distDir, "assets", "index-jkl012.js"), "console.log(4)")
  writeFileSync(join(distDir, "theme", "theme.css"), ":root {}")
  writeFileSync(join(distDir, "version.json"), '{"buildId":"build-3"}\n')
  return distDir
}

async function createApp(
  distDir: string | null,
  deskDistDir: string | null = null,
  evalDistDir: string | null = null,
  studioDistDir: string | null = null,
): Promise<NestExpressApplication> {
  const settings = distDir ? getWebAppSettings({ WEB_APP_DIST_DIR: distDir }) : null
  const deskSettings = deskDistDir ? getDeskAppSettings({ DESK_APP_DIST_DIR: deskDistDir }) : null
  const evalSettings = evalDistDir ? getEvalAppSettings({ EVAL_APP_DIST_DIR: evalDistDir }) : null
  const studioSettings = studioDistDir
    ? getStudioAppSettings({ STUDIO_APP_DIST_DIR: studioDistDir })
    : null
  const module = await Test.createTestingModule({
    controllers: [PrivatePingController, PublicPingController],
  }).compile()
  const app = module.createNestApplication<NestExpressApplication>()
  configureGlobalPrefix(app)
  registerWebApp(app, settings, deskSettings, evalSettings, studioSettings)
  await app.init()
  return app
}

describe("registerWebApp", () => {
  const previousEnv = { ...process.env }
  let app: NestExpressApplication

  beforeAll(async () => {
    process.env.WEB_APP_TITLE = "Acme Platform"
    process.env.WEB_OIDC_CLIENT_ID = "spa-client"
    app = await createApp(buildDist())
  })

  afterAll(async () => {
    process.env = previousEnv
    await app.close()
  })

  it("serves the entry page with the injected configuration at /", async () => {
    const response = await request(app.getHttpServer()).get("/").accept("text/html")
    expect(response.status).toBe(200)
    expect(response.headers["content-type"]).toMatch(/text\/html/)
    expect(response.headers["cache-control"]).toBe("no-store")
    expect(response.headers["permissions-policy"]).toBe("microphone=(self)")
    expect(response.text).toContain('"oidcClientId":"spa-client"')
    expect(response.text).toContain('"apiUrl":"/api"')
    expect(response.text).toContain("<title>Acme Platform</title>")
  })

  it("serves the entry page for every client route", async () => {
    const response = await request(app.getHttpServer())
      .get("/studio/agents/42/settings")
      .accept("text/html")
    expect(response.status).toBe(200)
    expect(response.text).toContain("window.__CONFIG__")
  })

  it("forbids framing the OAuth consent page, and lets only its own origin frame the others", async () => {
    const consent = await request(app.getHttpServer())
      .get("/oauth/authorize?client_id=x")
      .accept("text/html")
    const studio = await request(app.getHttpServer()).get("/studio").accept("text/html")

    expect(consent.headers["x-frame-options"]).toBe("DENY")
    expect(consent.headers["content-security-policy"]).toBe("frame-ancestors 'none'")
    expect(studio.headers["x-frame-options"]).toBe("SAMEORIGIN")
    expect(studio.headers["content-security-policy"]).toBe("frame-ancestors 'self'")
  })

  it("sends no frame restriction with the files of the build", async () => {
    const asset = await request(app.getHttpServer()).get("/assets/index-abc123.js")
    expect(asset.status).toBe(200)
    expect(asset.headers["x-frame-options"]).toBeUndefined()
    expect(asset.headers["content-security-policy"]).toBeUndefined()
  })

  it("lets any origin read the sandbox page of MCP App cards, and no other file", async () => {
    const sandbox = await request(app.getHttpServer()).get("/mcp-app-sandbox.html")
    expect(sandbox.status).toBe(200)
    expect(sandbox.headers["access-control-allow-origin"]).toBe("*")
    expect(sandbox.headers["content-security-policy"]).toBeUndefined()
    const asset = await request(app.getHttpServer()).get("/assets/index-abc123.js")
    expect(asset.headers["access-control-allow-origin"]).toBeUndefined()
  })

  it("serves hashed assets as immutable", async () => {
    const response = await request(app.getHttpServer()).get("/assets/index-abc123.js")
    expect(response.status).toBe(200)
    expect(response.headers["cache-control"]).toBe("public, max-age=31536000, immutable")
    expect(response.text).toBe("console.log(1)")
  })

  it("serves theme files with a short cache", async () => {
    const response = await request(app.getHttpServer()).get("/theme/logo.svg")
    expect(response.status).toBe(200)
    expect(response.headers["cache-control"]).toBe("public, max-age=300")
  })

  it("leaves the private API under /api to Nest", async () => {
    const served = await request(app.getHttpServer()).get("/api/ping").accept("text/html")
    expect(served.status).toBe(200)
    expect(served.body).toEqual({ pong: true })
    const unknown = await request(app.getHttpServer()).get("/api/nope").accept("text/html")
    expect(unknown.status).toBe(404)
    expect(unknown.headers["content-type"]).toMatch(/application\/json/)
  })

  it("leaves the public API under /public to Nest, without the prefix", async () => {
    const served = await request(app.getHttpServer()).get("/public/ping").accept("text/html")
    expect(served.status).toBe(200)
    expect(served.body).toEqual({ publicPong: true })
    expect((await request(app.getHttpServer()).get("/api/public/ping")).status).toBe(404)
    const unknown = await request(app.getHttpServer()).get("/public/nope").accept("text/html")
    expect(unknown.status).toBe(404)
  })

  it("leaves the well-known documents to Nest, whatever the client accepts", async () => {
    for (const accept of ["*/*", "text/html"]) {
      const response = await request(app.getHttpServer())
        .get("/.well-known/oauth-authorization-server/api/oauth")
        .accept(accept)
      expect(response.text).not.toContain("window.__CONFIG__")
      expect(response.status).toBe(404)
    }
  })

  it("does not answer a private route at the root", async () => {
    const response = await request(app.getHttpServer()).get("/ping").accept("application/json")
    expect(response.status).toBe(404)
  })

  it("never answers a non-navigation request with the entry page", async () => {
    expect((await request(app.getHttpServer()).post("/studio").send({})).status).toBe(404)
    const json = await request(app.getHttpServer()).get("/studio").accept("application/json")
    expect(json.status).toBe(404)
  })
})

describe("registerWebApp with the Desk", () => {
  const previousEnv = { ...process.env }
  let app: NestExpressApplication

  beforeAll(async () => {
    process.env.WEB_OIDC_CLIENT_ID = "spa-client"
    process.env.WEB_HELP_CENTER_URL = "https://help.example.org"
    app = await createApp(buildDist(), buildDeskDist())
  })

  afterAll(async () => {
    process.env = previousEnv
    await app.close()
  })

  it("serves the Desk's entry page, with the injected configuration, for its pages", async () => {
    for (const path of ["/app/", "/app/o/1/p/2/a/3/as/4"]) {
      const response = await request(app.getHttpServer()).get(path).accept("text/html")
      expect(response.status).toBe(200)
      expect(response.text).toContain("desk entry")
      expect(response.text).toContain('"oidcClientId":"spa-client"')
      expect(response.text).toContain('"helpCenterUrl":"https://help.example.org"')
      expect(response.headers["cache-control"]).toBe("no-store")
      expect(response.headers["permissions-policy"]).toBe("microphone=(self)")
    }
  })

  it("redirects /app to the Desk's base, with its query", async () => {
    const response = await request(app.getHttpServer()).get("/app?login_hint=a").accept("text/html")
    expect(response.status).toBe(301)
    expect(response.headers.location).toBe("/app/?login_hint=a")
  })

  it("serves the Desk's files, its hashed assets as immutable", async () => {
    const asset = await request(app.getHttpServer()).get("/app/assets/index-def456.js")
    expect(asset.status).toBe(200)
    expect(asset.headers["cache-control"]).toBe("public, max-age=31536000, immutable")
    const theme = await request(app.getHttpServer()).get("/app/theme/theme.css")
    expect(theme.status).toBe(200)
    expect(theme.headers["cache-control"]).toBe("public, max-age=300")
  })

  it("serves the Desk's version.json as a file no cache keeps, revalidated by its ETag", async () => {
    const manifest = await request(app.getHttpServer()).get("/app/version.json").accept("*/*")
    expect(manifest.status).toBe(200)
    expect(manifest.body).toEqual({ buildId: "build-1" })
    expect(manifest.headers["cache-control"]).toBe("no-cache")
    const etag = manifest.headers.etag
    expect(etag).toEqual(expect.any(String))

    const revalidated = await request(app.getHttpServer())
      .get("/app/version.json")
      .set("If-None-Match", String(etag))
    expect(revalidated.status).toBe(304)
  })

  it("answers a missing asset with a 404, never with an entry page", async () => {
    const response = await request(app.getHttpServer())
      .get("/app/assets/old-chunk.js")
      .accept("*/*")
    expect(response.status).toBe(404)
    expect(response.text).not.toContain("entry")
  })

  it("keeps the web front everywhere else", async () => {
    const response = await request(app.getHttpServer()).get("/application").accept("text/html")
    expect(response.text).toContain("<title>AgentStudio</title>")
    expect((await request(app.getHttpServer()).get("/assets/index-abc123.js")).status).toBe(200)
  })
})

describe("registerWebApp with the Evaluation app", () => {
  const previousEnv = { ...process.env }
  let app: NestExpressApplication

  beforeAll(async () => {
    process.env.WEB_OIDC_CLIENT_ID = "spa-client"
    process.env.WEB_HELP_CENTER_URL = "https://help.example.org"
    app = await createApp(buildDist(), buildDeskDist(), buildEvalDist())
  })

  afterAll(async () => {
    process.env = previousEnv
    await app.close()
  })

  it("serves the Evaluation app's entry page, with the injected configuration, for its pages", async () => {
    for (const path of ["/eval/", "/eval/o/1/p/2", "/eval/o/1/p/2/a/3", "/eval/auth/callback"]) {
      const response = await request(app.getHttpServer()).get(path).accept("text/html")
      expect(response.status).toBe(200)
      expect(response.text).toContain("evaluation entry")
      expect(response.text).toContain('"oidcClientId":"spa-client"')
      expect(response.text).toContain('"helpCenterUrl":"https://help.example.org"')
      expect(response.headers["cache-control"]).toBe("no-store")
    }
  })

  it("redirects /eval to the Evaluation app's base, with its query", async () => {
    const response = await request(app.getHttpServer())
      .get("/eval?login_hint=a")
      .accept("text/html")
    expect(response.status).toBe(301)
    expect(response.headers.location).toBe("/eval/?login_hint=a")
  })

  it("serves the Evaluation app's files, its hashed assets as immutable", async () => {
    const asset = await request(app.getHttpServer()).get("/eval/assets/index-ghi789.js")
    expect(asset.status).toBe(200)
    expect(asset.headers["cache-control"]).toBe("public, max-age=31536000, immutable")
    const theme = await request(app.getHttpServer()).get("/eval/theme/theme.css")
    expect(theme.status).toBe(200)
    expect(theme.headers["cache-control"]).toBe("public, max-age=300")
  })

  it("serves the Evaluation app's version.json as a file no cache keeps", async () => {
    const manifest = await request(app.getHttpServer()).get("/eval/version.json").accept("*/*")
    expect(manifest.status).toBe(200)
    expect(manifest.body).toEqual({ buildId: "build-2" })
    expect(manifest.headers["cache-control"]).toBe("no-cache")
  })

  it("answers a missing asset with a 404, never with an entry page", async () => {
    const response = await request(app.getHttpServer())
      .get("/eval/assets/old-chunk.js")
      .accept("*/*")
    expect(response.status).toBe(404)
    expect(response.text).not.toContain("entry")
  })

  it("keeps the Desk and the web front everywhere else", async () => {
    const desk = await request(app.getHttpServer()).get("/app/").accept("text/html")
    expect(desk.text).toContain("desk entry")
    const web = await request(app.getHttpServer()).get("/evaluation").accept("text/html")
    expect(web.text).toContain("<title>AgentStudio</title>")
  })
})

describe("registerWebApp without the Evaluation app", () => {
  it("leaves /eval to the web front", async () => {
    const app = await createApp(buildDist(), buildDeskDist())
    const response = await request(app.getHttpServer()).get("/eval/").accept("text/html")
    expect(response.text).toContain("<title>AgentStudio</title>")
    await app.close()
  })
})

describe("registerWebApp with the Studio", () => {
  const previousEnv = { ...process.env }
  let app: NestExpressApplication

  beforeAll(async () => {
    process.env.WEB_OIDC_CLIENT_ID = "spa-client"
    process.env.WEB_HELP_CENTER_URL = "https://help.example.org"
    app = await createApp(buildDist(), buildDeskDist(), buildEvalDist(), buildStudioDist())
  })

  afterAll(async () => {
    process.env = previousEnv
    await app.close()
  })

  it("serves the Studio's entry page, with the injected configuration, for its pages", async () => {
    for (const path of [
      "/playground/",
      "/playground/o/1/p/2",
      "/playground/o/1/p/2/a/3",
      "/playground/auth/callback",
    ]) {
      const response = await request(app.getHttpServer()).get(path).accept("text/html")
      expect(response.status).toBe(200)
      expect(response.text).toContain("studio entry")
      expect(response.text).toContain('"oidcClientId":"spa-client"')
      expect(response.text).toContain('"helpCenterUrl":"https://help.example.org"')
      expect(response.headers["cache-control"]).toBe("no-store")
    }
  })

  it("redirects /playground to the Studio's base, with its query", async () => {
    const response = await request(app.getHttpServer())
      .get("/playground?login_hint=a")
      .accept("text/html")
    expect(response.status).toBe(301)
    expect(response.headers.location).toBe("/playground/?login_hint=a")
  })

  it("serves the Studio's files, its hashed assets as immutable", async () => {
    const asset = await request(app.getHttpServer()).get("/playground/assets/index-jkl012.js")
    expect(asset.status).toBe(200)
    expect(asset.headers["cache-control"]).toBe("public, max-age=31536000, immutable")
    const theme = await request(app.getHttpServer()).get("/playground/theme/theme.css")
    expect(theme.status).toBe(200)
    expect(theme.headers["cache-control"]).toBe("public, max-age=300")
  })

  it("serves the Studio's version.json as a file no cache keeps", async () => {
    const manifest = await request(app.getHttpServer())
      .get("/playground/version.json")
      .accept("*/*")
    expect(manifest.status).toBe(200)
    expect(manifest.body).toEqual({ buildId: "build-3" })
    expect(manifest.headers["cache-control"]).toBe("no-cache")
  })

  it("answers a missing asset with a 404, never with an entry page", async () => {
    const response = await request(app.getHttpServer())
      .get("/playground/assets/old-chunk.js")
      .accept("*/*")
    expect(response.status).toBe(404)
    expect(response.text).not.toContain("entry")
  })

  it("keeps the Desk, the Evaluation app and the web front everywhere else", async () => {
    const desk = await request(app.getHttpServer()).get("/app/").accept("text/html")
    expect(desk.text).toContain("desk entry")
    const evaluation = await request(app.getHttpServer()).get("/eval/").accept("text/html")
    expect(evaluation.text).toContain("evaluation entry")
    const web = await request(app.getHttpServer()).get("/playgrounds").accept("text/html")
    expect(web.text).toContain("<title>AgentStudio</title>")
  })
})

describe("registerWebApp without the Studio", () => {
  it("leaves /playground to the web front", async () => {
    const app = await createApp(buildDist(), buildDeskDist(), buildEvalDist())
    const response = await request(app.getHttpServer()).get("/playground/").accept("text/html")
    expect(response.text).toContain("<title>AgentStudio</title>")
    await app.close()
  })
})

describe("registerWebApp without WEB_APP_DIST_DIR", () => {
  it("registers no route", async () => {
    const app = await createApp(null)
    expect((await request(app.getHttpServer()).get("/").accept("text/html")).status).toBe(404)
    expect((await request(app.getHttpServer()).get("/studio")).status).toBe(404)
    expect((await request(app.getHttpServer()).get("/api/ping")).status).toBe(200)
    await app.close()
  })
})
