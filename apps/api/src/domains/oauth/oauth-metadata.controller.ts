import type { AuthorizationServerMetadata } from "@modelcontextprotocol/server"
import { Controller, Get, Header, Req } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"
import type { Request } from "express"
import { PRIVATE_API_PATH } from "@/config/api-prefix"
import { getOAuthAuthorizationEndpoint, getOAuthIssuer } from "@/config/public-urls"

/**
 * RFC 8414 metadata of the authorization server. The issuer has a path
 * (`/api/oauth`), so the document sits at the well-known path followed by it.
 */
@Controller()
export class OAuthMetadataController {
  constructor(private readonly configService: ConfigService) {}

  @Get(`.well-known/oauth-authorization-server${PRIVATE_API_PATH}/oauth`)
  @Header("Cache-Control", "public, max-age=3600")
  getMetadata(@Req() request: Request): AuthorizationServerMetadata {
    const issuer = getOAuthIssuer(this.configService, request)
    return {
      issuer,
      authorization_endpoint: getOAuthAuthorizationEndpoint(this.configService, request),
      token_endpoint: `${issuer}/token`,
      registration_endpoint: `${issuer}/register`,
      revocation_endpoint: `${issuer}/revoke`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      // Public MCP clients send their id alone; apps authenticate with their secret (ADR 0029).
      token_endpoint_auth_methods_supported: ["none", "client_secret_basic", "client_secret_post"],
      revocation_endpoint_auth_methods_supported: [
        "none",
        "client_secret_basic",
        "client_secret_post",
      ],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
    }
  }
}
