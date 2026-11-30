import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import type { Repository } from "typeorm"
import { AgentEmbedConfig } from "../agent-embed-configs/agent-embed-config.entity"
import type { PublicChatRequest } from "../public-chat.request"

@Injectable()
export class EmbedTokenGuard implements CanActivate {
  constructor(
    @InjectRepository(AgentEmbedConfig)
    private readonly agentEmbedConfigRepository: Repository<AgentEmbedConfig>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<PublicChatRequest>()
    const embedToken = request.params.embedToken

    if (!embedToken) {
      throw new UnauthorizedException("Missing embed token")
    }

    const embedConfig = await this.agentEmbedConfigRepository.findOne({
      where: { embedToken },
      relations: ["agent"],
    })

    if (!embedConfig) {
      throw new UnauthorizedException("Invalid embed token")
    }

    if (!embedConfig.isEnabled) {
      throw new ForbiddenException("Embed access is disabled for this agent")
    }

    const origin = request.headers.origin
    const allowedOrigins = allowedCallerOrigins(embedConfig)
    if (allowedOrigins && origin && !allowedOrigins.includes(origin)) {
      throw new ForbiddenException("Origin not allowed")
    }

    request.embedConfig = embedConfig
    return true
  }
}

/**
 * The origins whose pages may call the public API with this embed token, or null when any may.
 *
 * An empty list of allowed sites checks nothing, in both modes. With a filled list:
 * - API mode: the partner's own pages call the API, so the caller is one of the allowed sites.
 * - Widget mode: the allowed sites frame the platform's widget, and the widget is what calls the
 *   API, from its own origin (WEB_AGENT_EMBED_URL). The browser checks the framing site
 *   (`frame-ancestors` on the widget page), and the API accepts the widget alone. Where the
 *   API does not know the widget's origin, it checks nothing.
 *
 * A request without an `Origin` header passes in every case: a script or a server writes the
 * header it wants, so the list only binds browsers.
 */
export function allowedCallerOrigins(
  embedConfig: Pick<AgentEmbedConfig, "integrationMode" | "allowedOrigins">,
  env: NodeJS.ProcessEnv = process.env,
): string[] | null {
  if (embedConfig.allowedOrigins.length === 0) return null
  if (embedConfig.integrationMode === "api") return embedConfig.allowedOrigins
  const widgetOrigin = toOrigin(env.WEB_AGENT_EMBED_URL)
  return widgetOrigin ? [widgetOrigin] : null
}

function toOrigin(url: string | undefined): string | null {
  const trimmed = url?.trim()
  if (!trimmed) return null
  const withScheme = /^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`
  return URL.canParse(withScheme) ? new URL(withScheme).origin : null
}
