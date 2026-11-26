import type { AgentCsvExtractionRunStatusChangedEventDto } from "@bayes-platform/api-contracts"
import { Injectable } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"
import { PostgresStatusStreamService } from "@/common/sse/postgres-status-stream.service"
import { AGENT_CSV_EXTRACTION_RUN_STATUS_CHANGED_CHANNEL } from "./agent-csv-extraction-run.constants"

@Injectable()
export class AgentCsvExtractionRunStatusStreamService extends PostgresStatusStreamService<AgentCsvExtractionRunStatusChangedEventDto> {
  constructor(configService: ConfigService) {
    super(configService, {
      channel: AGENT_CSV_EXTRACTION_RUN_STATUS_CHANGED_CHANNEL,
      expectedType: AGENT_CSV_EXTRACTION_RUN_STATUS_CHANGED_CHANNEL,
      serviceName: AgentCsvExtractionRunStatusStreamService.name,
      isExpectedEvent: (payload) =>
        payload.type === AGENT_CSV_EXTRACTION_RUN_STATUS_CHANGED_CHANNEL,
    })
  }
}
