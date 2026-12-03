import type { AppConfig } from "@/config/app-config"

const DEFAULT_MCP_SERVER_TITLE = "Agent platform"

/**
 * Name of the platform MCP server shown to MCP clients and on the OAuth
 * protected resource metadata. Each deployment sets its own with
 * `MCP_SERVER_TITLE`.
 */
export function getMcpServerTitle(appConfig: AppConfig): string {
  return appConfig.getString("MCP_SERVER_TITLE", DEFAULT_MCP_SERVER_TITLE)
}
