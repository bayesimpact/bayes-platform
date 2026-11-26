import type { ConfigService } from "@nestjs/config"

const DEFAULT_MCP_SERVER_TITLE = "Agent platform"

/**
 * Name of the platform MCP server shown to MCP clients and on the OAuth
 * protected resource metadata. Each deployment sets its own with
 * `MCP_SERVER_TITLE`.
 */
export function getMcpServerTitle(configService: ConfigService): string {
  return configService.get<string>("MCP_SERVER_TITLE")?.trim() || DEFAULT_MCP_SERVER_TITLE
}
