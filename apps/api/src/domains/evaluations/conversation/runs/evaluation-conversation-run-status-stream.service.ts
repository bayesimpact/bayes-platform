import type { EvaluationConversationRunStatusChangedEventDto } from "@bayes-platform/api-contracts"
import { Injectable } from "@nestjs/common"
import { PostgresStatusStreamService } from "@/common/sse/postgres-status-stream.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AppConfig } from "@/config/app-config"
import { EVALUATION_CONVERSATION_RUN_STATUS_CHANGED_CHANNEL } from "./evaluation-conversation-run.constants"

@Injectable()
export class EvaluationConversationRunStatusStreamService extends PostgresStatusStreamService<EvaluationConversationRunStatusChangedEventDto> {
  constructor(appConfig: AppConfig) {
    super(appConfig, {
      channel: EVALUATION_CONVERSATION_RUN_STATUS_CHANGED_CHANNEL,
      expectedType: EVALUATION_CONVERSATION_RUN_STATUS_CHANGED_CHANNEL,
      serviceName: EvaluationConversationRunStatusStreamService.name,
      isExpectedEvent: (payload) =>
        payload.type === EVALUATION_CONVERSATION_RUN_STATUS_CHANGED_CHANNEL,
    })
  }
}
