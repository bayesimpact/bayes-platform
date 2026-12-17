import { createMCPClient } from "@ai-sdk/mcp"
import { Logger } from "@nestjs/common"
import { McpClientService } from "./mcp-client.service"

jest.mock("@ai-sdk/mcp", () => ({
  createMCPClient: jest.fn(),
}))

describe("McpClientService", () => {
  const buildService = () => new McpClientService()

  const transportHeaders = (): Record<string, string> | undefined => {
    const [firstCall] = jest.mocked(createMCPClient).mock.calls
    if (!firstCall) throw new Error("createMCPClient was not called")
    const { transport } = firstCall[0]
    return (transport as { headers?: Record<string, string> }).headers
  }

  beforeEach(() => {
    jest.mocked(createMCPClient).mockReset()
    jest.mocked(createMCPClient).mockResolvedValue({
      tools: async () => ({}),
      close: async () => {},
      readResource: async () => ({ contents: [] }),
    } as unknown as Awaited<ReturnType<typeof createMCPClient>>)
  })

  it("should not send an authorization header when no api key is configured", async () => {
    await buildService().connect({ url: "https://tools.example.test/mcp" })

    expect(transportHeaders()).toBeUndefined()
  })

  it("should degrade to an empty toolset when the server cannot be reached", async () => {
    // The failure is logged by design; keep it out of the test output.
    const loggedError = jest.spyOn(Logger.prototype, "error").mockImplementation(() => {})
    jest.mocked(createMCPClient).mockRejectedValue(new Error("connection refused"))

    const session = await buildService().connect({ url: "https://tools.example.test/mcp" })

    expect(session.tools).toEqual({})
    expect(loggedError).toHaveBeenCalled()
    loggedError.mockRestore()
  })

  describe("inspect", () => {
    it("should list the tools of a server that answers", async () => {
      const close = jest.fn(async () => {})
      jest.mocked(createMCPClient).mockResolvedValue({
        listTools: async () => ({
          tools: [{ name: "search", description: "Searches." }, { name: "fetch" }],
        }),
        close,
      } as unknown as Awaited<ReturnType<typeof createMCPClient>>)

      const inspection = await buildService().inspect({
        url: "https://tools.example.test/mcp",
        apiKey: "sk-configured-key",
      })

      expect(inspection).toEqual({
        isConnected: true,
        tools: [
          { name: "search", description: "Searches." },
          { name: "fetch", description: null },
        ],
      })
      expect(transportHeaders()).toEqual({ Authorization: "Bearer sk-configured-key" })
      await Promise.resolve()
      expect(close).toHaveBeenCalled()
    })

    it("should return the reason of a failure instead of an empty toolset", async () => {
      // The failure is logged by design; keep it out of the test output.
      const loggedWarning = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => {})
      jest
        .mocked(createMCPClient)
        .mockRejectedValue(
          new Error("MCP HTTP Transport Error: POSTing to endpoint (HTTP 403): forbidden"),
        )

      const inspection = await buildService().inspect({ url: "https://tools.example.test/mcp" })

      expect(inspection).toEqual({
        isConnected: false,
        error: expect.objectContaining({ code: "forbidden", httpStatus: 403 }),
      })
      loggedWarning.mockRestore()
    })

    it("should give up on a server that never answers", async () => {
      jest.useFakeTimers()
      const loggedWarning = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => {})
      jest.mocked(createMCPClient).mockReturnValue(new Promise(() => {}))

      const pendingInspection = buildService().inspect({ url: "https://tools.example.test/mcp" })
      await jest.advanceTimersByTimeAsync(10_000)

      expect(await pendingInspection).toEqual({
        isConnected: false,
        error: expect.objectContaining({ code: "timeout" }),
      })
      loggedWarning.mockRestore()
      jest.useRealTimers()
    })
  })
})
