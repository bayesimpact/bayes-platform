import { afterEach, describe, expect, it, vi } from "vitest"
import { servedSandboxPage } from "./sandbox-page"
import { probeMcpAppSandbox } from "./sandbox-probe"

const SANDBOX_ORIGIN = "https://usercontent.example"

/** Answers the probe's requests by their mode, as a network would. */
function stubFetch(answers: { cors: () => Promise<Response>; noCors: () => Promise<Response> }) {
  const fetchMock = vi.fn((_url: string | URL | Request, init?: RequestInit) =>
    init?.mode === "no-cors" ? answers.noCors() : answers.cors(),
  )
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

const unreachable = () => Promise.reject(new TypeError("Failed to fetch"))

describe("probeMcpAppSandbox", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("recognizes the sandbox page its origin serves", async () => {
    const fetchMock = stubFetch({
      cors: () => Promise.resolve(new Response(servedSandboxPage())),
      noCors: unreachable,
    })

    expect(await probeMcpAppSandbox(SANDBOX_ORIGIN)).toBe("sandbox_page")
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${SANDBOX_ORIGIN}/mcp-app-sandbox.html`)
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ credentials: "omit", cache: "no-store" })
  })

  it("works in a browser that has no `AbortSignal.timeout`", async () => {
    vi.stubGlobal("AbortSignal", { ...AbortSignal, timeout: undefined })
    stubFetch({
      cors: () => Promise.resolve(new Response(servedSandboxPage())),
      noCors: unreachable,
    })

    expect(await probeMcpAppSandbox(SANDBOX_ORIGIN)).toBe("sandbox_page")
  })

  it("says something else answered when the page it reads is not the sandbox", async () => {
    stubFetch({
      cors: () => Promise.resolve(new Response("<html>Access denied</html>")),
      noCors: unreachable,
    })

    expect(await probeMcpAppSandbox(SANDBOX_ORIGIN)).toBe("other_answer")
  })

  it("says something else answered when the origin answers with an error", async () => {
    stubFetch({
      cors: () => Promise.resolve(new Response(servedSandboxPage(), { status: 503 })),
      noCors: unreachable,
    })

    expect(await probeMcpAppSandbox(SANDBOX_ORIGIN)).toBe("other_answer")
  })

  it("says something else answered when the browser may not read the answer", async () => {
    stubFetch({ cors: unreachable, noCors: () => Promise.resolve(new Response(null)) })

    expect(await probeMcpAppSandbox(SANDBOX_ORIGIN)).toBe("other_answer")
  })

  it("says nothing answered when no request gets through", async () => {
    stubFetch({ cors: unreachable, noCors: unreachable })

    expect(await probeMcpAppSandbox(SANDBOX_ORIGIN)).toBe("no_answer")
  })
})
