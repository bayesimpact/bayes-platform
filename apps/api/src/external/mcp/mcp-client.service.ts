import { isIP } from "node:net"
import type { McpServerConnectionErrorDto, McpServerToolDto } from "@bayes-platform/api-contracts"
import {
  type CallToolResult,
  Client,
  type ReadResourceResult,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client"
import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common"
import { Agent, fetch as undiciFetch } from "undici"
import {
  createPublicAddressLookup,
  isPrivateAddress,
  toBareHostname,
} from "@/common/network/public-address"
import {
  buildMcpRequestHeaders,
  type McpConversationContext,
} from "@/external/mcp/mcp-request-headers"
import { automaticTools } from "./automatic-tools"
import { MCP_APP_MIME_TYPE } from "./mcp-app-resource"
import {
  describeMcpConnectionError,
  McpAddressNotAllowedError,
  McpConnectionTimeoutError,
} from "./mcp-connection-error"
import { type McpTool, mcpTool } from "./mcp-tool"

const MCP_APP_CLIENT_CAPABILITIES = {
  extensions: {
    "io.modelcontextprotocol/ui": {
      mimeTypes: [MCP_APP_MIME_TYPE],
    },
  },
}

const CLIENT_INFO = { name: "bayes-platform", version: "1.0.0" }

/** A configuration page waits on this call, so it gives up well before the HTTP request does. */
const INSPECTION_TIMEOUT_MS = 10_000

export type McpResourceReadResult = ReadResourceResult

export type McpConnectionConfig = {
  /** Stable server ID supplied by the platform, never a tool argument. */
  id?: string
  url: string
  apiKey?: string
  /** Static headers from the server's configuration. */
  headers?: Record<string, string>
  /** Conversation the tools will be called for (forwarded as headers). */
  context?: McpConversationContext
  /** A redirect fails the request unless this is true (servers the platform runs itself). */
  followRedirects?: boolean
  /**
   * Every connection checks the address the host resolves to, and refuses a private one. Set for
   * a server a project configured at a public address: a DNS answer that changes after the URL
   * check cannot lead the request into the platform's network.
   */
  publicAddressesOnly?: boolean
}

export type McpInspection =
  | { isConnected: true; tools: McpServerToolDto[] }
  | { isConnected: false; error: McpServerConnectionErrorDto }

export type McpSession = {
  tools: McpTool[]
  close: () => Promise<void>
  readResource: (uri: string) => Promise<McpResourceReadResult>
}

@Injectable()
export class McpClientService implements OnModuleDestroy {
  private readonly logger = new Logger(McpClientService.name)

  /** The dispatcher of the servers on public addresses, created on first use. */
  private publicAddressDispatcher?: Agent

  async connect(config: McpConnectionConfig): Promise<McpSession> {
    let client: Client | undefined
    try {
      client = await this.openClient(config)

      const connectedClient = client
      const callTool = async (name: string, input: Record<string, unknown>) =>
        (await connectedClient.callTool({ name, arguments: input })) as CallToolResult
      const { tools } = await connectedClient.listTools()
      return {
        tools: automaticTools(tools, config.id).map((listedTool) => mcpTool(listedTool, callTool)),
        close: () => connectedClient.close(),
        readResource: (uri: string) => connectedClient.readResource({ uri }),
      }
    } catch (error) {
      this.logger.error(
        `Failed to connect to MCP server at ${config.url}: ${error instanceof Error ? error.message : error}`,
        error instanceof Error ? error.stack : undefined,
      )
      await client?.close()
      return {
        tools: [],
        close: async () => {},
        readResource: async () => {
          throw new Error("MCP client is not connected")
        },
      }
    }
  }

  /**
   * Connects once to tell whether the server answers and which tools it
   * exposes. Unlike `connect`, a failure is returned to the caller, who is
   * someone configuring the server and needs to know why.
   */
  async inspect(config: McpConnectionConfig): Promise<McpInspection> {
    const opening = this.openClient(config)
    let timer: NodeJS.Timeout | undefined
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new McpConnectionTimeoutError(INSPECTION_TIMEOUT_MS)),
          INSPECTION_TIMEOUT_MS,
        )
      })
      const listTools = async () => (await opening).listTools()
      const { tools } = await Promise.race([listTools(), timeout])
      return {
        isConnected: true,
        tools: tools.map((tool) => ({ name: tool.name, description: tool.description ?? null })),
      }
    } catch (error) {
      const described = describeMcpConnectionError(error)
      this.logger.warn(
        `MCP server inspection failed at ${config.url}: ${described.code} (${described.detail})`,
      )
      return { isConnected: false, error: described }
    } finally {
      clearTimeout(timer)
      // Not awaited: after a timeout the client may still be opening, and the
      // caller should not wait for it. It is closed whenever it gets there.
      opening.then((client) => client.close()).catch(() => {})
    }
  }

  private async openClient(config: McpConnectionConfig): Promise<Client> {
    const headers = buildMcpRequestHeaders({
      apiKey: config.apiKey,
      staticHeaders: config.headers,
      context: config.context,
    })
    const transport = new StreamableHTTPClientTransport(new URL(config.url), {
      requestInit: {
        headers,
        redirect: !config.publicAddressesOnly && config.followRedirects ? "follow" : "error",
      },
      ...(config.publicAddressesOnly ? { fetch: this.publicAddressFetch } : {}),
    })
    const client = new Client(CLIENT_INFO, { capabilities: MCP_APP_CLIENT_CAPABILITIES })
    try {
      await client.connect(transport)
    } catch (error) {
      await client.close().catch(() => {})
      throw error
    }
    return client
  }

  async onModuleDestroy(): Promise<void> {
    const dispatcher = this.publicAddressDispatcher
    if (!dispatcher || dispatcher.closed || dispatcher.destroyed) return
    await dispatcher.close()
  }

  /**
   * The fetch of a server on a public address. Its connections resolve the host and refuse a
   * private address, and a redirect fails the request. Node does not resolve an address, so an
   * address in the URL is checked here.
   */
  private readonly publicAddressFetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const requestUrl = new URL(
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
    )
    const hostname = toBareHostname(requestUrl)
    if (isIP(hostname) && isPrivateAddress(hostname)) {
      throw new McpAddressNotAllowedError(`The host ${hostname} is not a public address`)
    }
    this.publicAddressDispatcher ??= new Agent({
      connect: {
        lookup: createPublicAddressLookup({
          refusal: (message) => new McpAddressNotAllowedError(message),
        }),
      },
    })
    return (await undiciFetch(input as Parameters<typeof undiciFetch>[0], {
      ...(init as Parameters<typeof undiciFetch>[1]),
      redirect: "error",
      dispatcher: this.publicAddressDispatcher,
    })) as unknown as Response
  }
}
