import { OAUTH_GRANTABLE_PERMISSIONS } from "@bayes-platform/api-contracts"
import type { OAuthProtectedResourceMetadata } from "@modelcontextprotocol/server"
import { Controller, Get, Header, Req } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"
import type { Request } from "express"
import { PRIVATE_API_PATH } from "@/config/api-prefix"
import { getMcpServerTitle } from "@/config/mcp-server-title"
import { getMcpResourceUrl, getOAuthIssuer } from "@/config/public-urls"
import { MCP_ENDPOINT_PATH, PROTECTED_RESOURCE_METADATA_PATH } from "./mcp-endpoint.urls"

/**
 * RFC 9728 protected resource metadata of the MCP endpoint, served outside
 * the `api` prefix at the path the RFC derives from the resource URL. The
 * authorization server is the API's own (ADR 0028).
 */
@Controller()
export class McpProtectedResourceController {
  constructor(private readonly configService: ConfigService) {}

  @Get(`${PROTECTED_RESOURCE_METADATA_PATH}${PRIVATE_API_PATH}/${MCP_ENDPOINT_PATH}`)
  @Header("Access-Control-Allow-Origin", "*")
  getMetadata(@Req() request: Request): OAuthProtectedResourceMetadata {
    return {
      resource: getMcpResourceUrl(this.configService, request),
      authorization_servers: [getOAuthIssuer(this.configService, request)],
      scopes_supported: [...OAUTH_GRANTABLE_PERMISSIONS],
      bearer_methods_supported: ["header"],
      resource_name: getMcpServerTitle(this.configService),
    }
  }
}
