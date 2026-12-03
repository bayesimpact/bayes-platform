import type { ExtractionAgentSessionStatusChangedEventDto } from "@bayes-platform/api-contracts"
import { Injectable } from "@nestjs/common"
import { PostgresStatusStreamService } from "@/common/sse/postgres-status-stream.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AppConfig } from "@/config/app-config"
import { EXTRACTION_AGENT_SESSION_STATUS_CHANGED_CHANNEL } from "./extraction-agent-session.constants"

@Injectable()
export class ExtractionAgentSessionStatusStreamService extends PostgresStatusStreamService<ExtractionAgentSessionStatusChangedEventDto> {
  constructor(appConfig: AppConfig) {
    super(appConfig, {
      channel: EXTRACTION_AGENT_SESSION_STATUS_CHANGED_CHANNEL,
      expectedType: EXTRACTION_AGENT_SESSION_STATUS_CHANGED_CHANNEL,
      serviceName: ExtractionAgentSessionStatusStreamService.name,
      isExpectedEvent: (payload) =>
        payload.type === EXTRACTION_AGENT_SESSION_STATUS_CHANGED_CHANNEL,
    })
  }
}
