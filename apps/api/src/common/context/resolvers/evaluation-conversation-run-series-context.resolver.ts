import { Injectable, NotFoundException } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunSeriesRepository } from "@/domains/evaluations/conversation/run-series/evaluation-conversation-run-series.repository"
import type { ContextResolver, ResolvableRequest } from "../context-resolver.interface"
import type { EndpointRequestWithEvaluationConversationRunSeries } from "../request.interface"
import { getRequiredConnectScope } from "../request-context.helpers"

/** The conversation run series of the path, with its version and its runs in position order. */
@Injectable()
export class EvaluationConversationRunSeriesContextResolver implements ContextResolver {
  readonly resource = "evaluationConversationRunSeries" as const

  constructor(private readonly seriesRepository: EvaluationConversationRunSeriesRepository) {}

  async resolve(request: ResolvableRequest): Promise<void> {
    const requestWithParams = request as ResolvableRequest & {
      params: { evaluationConversationRunSeriesId?: string }
    }
    const seriesId = requestWithParams.params?.evaluationConversationRunSeriesId

    if (!seriesId || seriesId === ":evaluationConversationRunSeriesId")
      throw new NotFoundException()

    const requestWithSeries = request as EndpointRequestWithEvaluationConversationRunSeries
    const series = await this.seriesRepository.findOneWithRuns(
      getRequiredConnectScope(requestWithSeries),
      seriesId,
    )
    if (!series) throw new NotFoundException()

    requestWithSeries.evaluationConversationRunSeries = series
  }
}
