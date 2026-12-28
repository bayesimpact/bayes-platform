import {
  type CallToolResult,
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client"
import { Logger } from "@nestjs/common"
import { McpClientService } from "./mcp-client.service"

const mockClient = {
  connect: jest.fn(),
  listTools: jest.fn(),
  callTool: jest.fn(),
  readResource: jest.fn(),
  close: jest.fn(),
}

jest.mock("@modelcontextprotocol/client", () => ({
  Client: jest.fn().mockImplementation(() => mockClient),
  StreamableHTTPClientTransport: jest.fn().mockImplementation(() => ({})),
}))

type TransportOptions = {
  requestInit?: { headers?: Record<string, string>; redirect?: string }
  fetch?: unknown
}

describe("McpClientService", () => {
  const buildService = () => new McpClientService()

  const transportOptions = (): TransportOptions => {
    const [firstCall] = jest.mocked(StreamableHTTPClientTransport).mock.calls
    if (!firstCall) throw new Error("No transport was created")
    return firstCall[1] as TransportOptions
  }

  beforeEach(() => {
    jest.mocked(Client).mockClear()
    jest.mocked(StreamableHTTPClientTransport).mockClear()
    for (const mockFunction of Object.values(mockClient)) mockFunction.mockReset()
    mockClient.connect.mockResolvedValue(undefined)
    mockClient.listTools.mockResolvedValue({ tools: [] })
    mockClient.close.mockResolvedValue(undefined)
    mockClient.readResource.mockResolvedValue({ contents: [] })
  })

  it("keeps writes out of the model's toolset even with duplicate names or conflicting annotations", async () => {
    const inputSchema = { type: "object" }
    mockClient.listTools.mockResolvedValue({
      tools: [
        { name: "search", inputSchema },
        {
          name: "submit",
          inputSchema,
          annotations: { readOnlyHint: false, destructiveHint: false },
        },
        { name: "submit", inputSchema },
        { name: "cancel", inputSchema, annotations: { destructiveHint: true, readOnlyHint: true } },
        { name: "reschedule", inputSchema, _meta: { "bayes.org/requiresConfirmation": true } },
      ],
    })
    const session = await buildService().connect({ url: "https://tools.example.test/mcp" })
    expect(session.tools.map((tool) => tool.name)).toEqual(["search"])
    expect(mockClient.callTool).not.toHaveBeenCalled()
  })

  it("should not send an authorization header when no api key is configured", async () => {
    await buildService().connect({ url: "https://tools.example.test/mcp" })

    expect(transportOptions().requestInit?.headers).toEqual({})
  })

  it("should refuse redirects unless the server allows them", async () => {
    await buildService().connect({ url: "https://tools.example.test/mcp" })
    expect(transportOptions().requestInit?.redirect).toBe("error")

    jest.mocked(StreamableHTTPClientTransport).mockClear()
    await buildService().connect({ url: "https://tools.example.test/mcp", followRedirects: true })
    expect(transportOptions().requestInit?.redirect).toBe("follow")
  })

  it("should refuse redirects and use its own fetch for a server on a public address", async () => {
    await buildService().connect({
      url: "https://tools.example.test/mcp",
      followRedirects: true,
      publicAddressesOnly: true,
    })

    expect(transportOptions().requestInit?.redirect).toBe("error")
    expect(transportOptions().fetch).toEqual(expect.any(Function))
  })

  it("should expose the server's tools, their closed schema and their MCP App metadata", async () => {
    const callResult: CallToolResult = {
      content: [
        { type: "text", text: "Found it." },
        { type: "image", data: "aW1hZ2U=", mimeType: "image/png" },
        { type: "resource_link", uri: "file:///notes.txt", name: "notes" },
      ],
    }
    mockClient.listTools.mockResolvedValue({
      tools: [
        {
          name: "search",
          description: "Searches the documents.",
          inputSchema: { type: "object", properties: { query: { type: "string" } } },
          _meta: { ui: { resourceUri: "ui://search/app.html" } },
        },
        { name: "ping", inputSchema: { type: "object" } },
      ],
    })
    mockClient.callTool.mockResolvedValue(callResult)

    const session = await buildService().connect({ url: "https://tools.example.test/mcp" })

    expect(session.tools.map((tool) => tool.name)).toEqual(["search", "ping"])
    const [search, ping] = session.tools
    expect(search?.role).toBe("roundTrip")
    expect(search?.description).toBe("Searches the documents.")
    expect(search?.inputSchema.source).toEqual({
      kind: "json",
      schema: {
        type: "object",
        properties: { query: { type: "string" } },
        additionalProperties: false,
      },
    })
    expect(search?._meta).toEqual({ ui: { resourceUri: "ui://search/app.html" } })
    expect(ping?.description).toBe("")
    expect(ping?.inputSchema.hasNoProperties).toBe(true)
    expect(ping?._meta).toBeUndefined()

    const result = await search?.execute({ query: "leave" }, { callId: "call-1" })
    expect(mockClient.callTool).toHaveBeenCalledWith({
      name: "search",
      arguments: { query: "leave" },
    })
    expect(result).toBe(callResult)
    expect(await search?.toModelOutput?.(callResult)).toEqual({
      type: "content",
      value: [
        { type: "text", text: "Found it." },
        { type: "image-data", data: "aW1hZ2U=", mediaType: "image/png" },
        {
          type: "text",
          text: JSON.stringify({ type: "resource_link", uri: "file:///notes.txt", name: "notes" }),
        },
      ],
    })
  })

  it("should read a resource and close the client", async () => {
    const session = await buildService().connect({ url: "https://tools.example.test/mcp" })

    await session.readResource("ui://search/app.html")
    await session.close()

    expect(mockClient.readResource).toHaveBeenCalledWith({ uri: "ui://search/app.html" })
    expect(mockClient.close).toHaveBeenCalled()
  })

  it("should degrade to an empty toolset and close the client when the server refuses", async () => {
    const loggedError = jest.spyOn(Logger.prototype, "error").mockImplementation(() => {})
    mockClient.connect.mockRejectedValue(new Error("connection refused"))

    const session = await buildService().connect({ url: "https://tools.example.test/mcp" })

    expect(session.tools).toEqual([])
    expect(mockClient.close).toHaveBeenCalled()
    loggedError.mockRestore()
  })

  describe("inspect", () => {
    it("should list the tools of a server that answers", async () => {
      mockClient.listTools.mockResolvedValue({
        tools: [
          { name: "search", description: "Searches.", inputSchema: { type: "object" } },
          { name: "fetch", inputSchema: { type: "object" } },
        ],
      })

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
      expect(transportOptions().requestInit?.headers).toEqual({
        Authorization: "Bearer sk-configured-key",
      })
      await Promise.resolve()
      expect(mockClient.close).toHaveBeenCalled()
    })

    it("should return the reason of a failure instead of an empty toolset", async () => {
      // The failure is logged by design; keep it out of the test output.
      const loggedWarning = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => {})
      mockClient.connect.mockRejectedValue(
        Object.assign(new Error("Error POSTing to endpoint: forbidden"), {
          name: "SdkHttpError",
          status: 403,
        }),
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
      mockClient.connect.mockReturnValue(new Promise(() => {}))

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
