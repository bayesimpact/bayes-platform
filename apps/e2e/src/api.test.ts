import assert from "node:assert/strict"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { after, before, test } from "node:test"
import { type APIRequestContext, request } from "@playwright/test"
import { openApi } from "./api.ts"

/** The router of the worktree environments, which answers 503 with a page for a stopped one. */
const stoppedEnvironment = createServer((_request, response) => {
  response.writeHead(503, { "Content-Type": "text/html" }).end("<html>Nothing runs here</html>")
})
const signInPage = createServer((_request, response) => {
  response.writeHead(200, { "Content-Type": "application/json" }).end('{"access_token":"token"}')
})

let client: APIRequestContext
let stoppedUrl: string
let signInUrl: string

before(async () => {
  client = await request.newContext()
  stoppedUrl = await listen(stoppedEnvironment)
  signInUrl = await listen(signInPage)
})

after(async () => {
  await client.dispose()
  stoppedEnvironment.close()
  signInPage.close()
})

test("says how to change the app's address when its environment is stopped", async () => {
  const api = await openApi(client, {
    baseUrl: stoppedUrl,
    widgetUrl: stoppedUrl,
    issuerUrl: signInUrl,
    userEmail: "admin@example.org",
    testerEmail: "member@example.org",
    secondReviewerEmail: "reviewer@example.org",
  })
  await assert.rejects(api.acceptTerms(), {
    message: `No answer from ${stoppedUrl}. Start the app, or set E2E_BASE_URL.`,
  })
})

test("says how to change the sign-in page's address when its environment is stopped", async () => {
  const target = {
    baseUrl: stoppedUrl,
    widgetUrl: stoppedUrl,
    issuerUrl: stoppedUrl,
    userEmail: "admin@example.org",
    testerEmail: "member@example.org",
    secondReviewerEmail: "reviewer@example.org",
  }
  await assert.rejects(openApi(client, target), {
    message: `No answer from ${stoppedUrl}. Start the sign-in page, or set E2E_OIDC_ISSUER_URL.`,
  })
})

function listen(server: ReturnType<typeof createServer>): Promise<string> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo
      resolve(`http://127.0.0.1:${port}`)
    })
  })
}
