import { Injectable, NotFoundException } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationExtractionRunSeriesRepository } from "@/domains/evaluations/extraction/run-series/evaluation-extraction-run-series.repository"
import type { ContextResolver, ResolvableRequest } from "../context-resolver.interface"
import type { EndpointRequestWithEvaluationExtractionRunSeries } from "../request.interface"
import { getRequiredConnectScope } from "../request-context.helpers"

/** The extraction run series of the path, with its version and its runs in position order. */
@Injectable()
export class EvaluationExtractionRunSeriesContextResolver implements ContextResolver {
  readonly resource = "evaluationExtractionRunSeries" as const

  constructor(private readonly seriesRepository: EvaluationExtractionRunSeriesRepository) {}

  async resolve(request: ResolvableRequest): Promise<void> {
    const requestWithParams = request as ResolvableRequest & {
      params: { evaluationExtractionRunSeriesId?: string }
    }
    const seriesId = requestWithParams.params?.evaluationExtractionRunSeriesId

    if (!seriesId || seriesId === ":evaluationExtractionRunSeriesId") throw new NotFoundException()

    const requestWithSeries = request as EndpointRequestWithEvaluationExtractionRunSeries
    const series = await this.seriesRepository.findOneWithRuns(
      getRequiredConnectScope(requestWithSeries),
      seriesId,
    )
    if (!series) throw new NotFoundException()

    requestWithSeries.evaluationExtractionRunSeries = series
  }
}
