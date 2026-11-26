import type { EvaluationConversationRunStatusChangedEventDto } from "@bayes-platform/api-contracts"
import { Injectable } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"
import { PostgresStatusStreamService } from "@/common/sse/postgres-status-stream.service"
import { EVALUATION_CONVERSATION_RUN_STATUS_CHANGED_CHANNEL } from "./evaluation-conversation-run.constants"

@Injectable()
export class EvaluationConversationRunStatusStreamService extends PostgresStatusStreamService<EvaluationConversationRunStatusChangedEventDto> {
  constructor(configService: ConfigService) {
    super(configService, {
      channel: EVALUATION_CONVERSATION_RUN_STATUS_CHANGED_CHANNEL,
      expectedType: EVALUATION_CONVERSATION_RUN_STATUS_CHANGED_CHANNEL,
      serviceName: EvaluationConversationRunStatusStreamService.name,
      isExpectedEvent: (payload) =>
        payload.type === EVALUATION_CONVERSATION_RUN_STATUS_CHANGED_CHANNEL,
    })
  }
}
