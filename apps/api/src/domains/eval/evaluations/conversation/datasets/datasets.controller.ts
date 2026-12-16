import { EvalConversationDatasetsRoutes } from "@bayes-platform/eval-contracts"
import { Controller, Req } from "@nestjs/common"
import type {
  EndpointRequestWithEvaluationConversationDataset,
  EndpointRequestWithProject,
} from "@/common/context/request.interface"
import { getRequiredConnectScope } from "@/common/context/request-context.helpers"
import { RouteInput } from "@/common/schema-route/route-input.decorator"
import { SchemaRoute } from "@/common/schema-route/schema-route.decorator"
import type {
  SchemaRouteInput,
  SchemaRouteResponse,
} from "@/common/schema-route/schema-route.types"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationDatasetsService } from "@/domains/evaluations/conversation/datasets/evaluation-conversation-datasets.service"
import {
  EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_DELETE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_READ_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
} from "@/domains/rbac/rbac.constants"
import {
  subsetRecordsOnDeleteOf,
  toConversationDatasetDto,
  toConversationDatasetRecordDto,
  toConversationDatasetSubsetDto,
} from "./dataset.mappers"

/**
 * The conversation datasets of a project and their records. `EvaluationConversationDatasetsController`
 * still serves the list to the Studio, with the Studio's fields: a change to one list goes to the
 * other.
 */
@Controller()
export class EvalConversationDatasetsController {
  constructor(private readonly datasetsService: EvaluationConversationDatasetsService) {}

  @SchemaRoute(EvalConversationDatasetsRoutes.getAll, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_READ_PERMISSION, on: "project" },
    context: ["organization", "project"],
  })
  async getAll(
    @Req() request: EndpointRequestWithProject,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.getAll>> {
    const connectScope = getRequiredConnectScope(request)
    const datasets = await this.datasetsService.listDatasets({ connectScope })
    const [recordCountByDatasetId, validatedCountByDatasetId, subsetsByDatasetId] =
      await Promise.all([
        this.datasetsService.countRecordsByDatasetId({ connectScope }),
        this.datasetsService.countValidatedRecordsByDatasetId({ connectScope }),
        this.datasetsService.listSubsetsByDatasetId({ connectScope }),
      ])
    return {
      data: datasets.map((dataset) =>
        toConversationDatasetDto({
          dataset,
          recordCount: recordCountByDatasetId[dataset.id] ?? 0,
          validatedRecordCount: validatedCountByDatasetId[dataset.id],
          subsets: subsetsByDatasetId[dataset.id],
        }),
      ),
    }
  }

  /** The schema refuses a page or a limit out of bounds, which the old handler clamped. */
  @SchemaRoute(EvalConversationDatasetsRoutes.getRecords, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_READ_PERMISSION, on: "project" },
    context: ["organization", "project"],
  })
  async getRecords(
    @Req() request: EndpointRequestWithProject,
    @RouteInput() {
      params,
      query,
    }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.getRecords>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.getRecords>> {
    const { records, total } = await this.datasetsService.listDatasetRecordsPaginated({
      connectScope: getRequiredConnectScope(request),
      datasetId: params.datasetId,
      page: query.page,
      limit: query.limit,
    })
    return {
      data: {
        records: records.map(toConversationDatasetRecordDto),
        total,
        page: query.page,
        limit: query.limit,
      },
    }
  }

  @SchemaRoute(EvalConversationDatasetsRoutes.createOne, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION, on: "project" },
    context: ["organization", "project"],
    activity: { action: "evaluationConversationDataset.create" },
  })
  async createOne(
    @Req() request: EndpointRequestWithProject,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.createOne>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.createOne>> {
    await this.datasetsService.createDataset({
      connectScope: getRequiredConnectScope(request),
      name: payload.name,
    })
    return { data: { success: true } }
  }

  /** No dataset context, as today: the service answers 404 for a dataset of another project. */
  @SchemaRoute(EvalConversationDatasetsRoutes.renameOne, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project"],
    activity: { action: "evaluationConversationDataset.rename" },
  })
  async renameOne(
    @Req() request: EndpointRequestWithProject,
    @RouteInput() {
      params,
      payload,
    }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.renameOne>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.renameOne>> {
    await this.datasetsService.renameDataset({
      connectScope: getRequiredConnectScope(request),
      datasetId: params.datasetId,
      name: payload.name,
    })
    return { data: { success: true } }
  }

  /** A dataset of another project is not found, as one that does not exist. */
  @SchemaRoute(EvalConversationDatasetsRoutes.duplicateOne, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationDataset"],
    activity: { action: "evaluationConversationDataset.duplicate" },
  })
  async duplicateOne(
    @Req() request: EndpointRequestWithEvaluationConversationDataset,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.duplicateOne>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.duplicateOne>> {
    const connectScope = getRequiredConnectScope(request)
    const dataset = await this.datasetsService.duplicateDataset({
      connectScope,
      datasetId: request.evaluationConversationDataset.id,
      name: payload.name,
    })
    const [recordCount, validatedCountByDatasetId, subsetsByDatasetId] = await Promise.all([
      this.datasetsService.countRecords({ connectScope, datasetId: dataset.id }),
      this.datasetsService.countValidatedRecordsByDatasetId({
        connectScope,
        datasetIds: [dataset.id],
      }),
      this.datasetsService.listSubsetsByDatasetId({ connectScope, datasetIds: [dataset.id] }),
    ])
    return {
      data: toConversationDatasetDto({
        dataset,
        recordCount,
        validatedRecordCount: validatedCountByDatasetId[dataset.id],
        subsets: subsetsByDatasetId[dataset.id],
      }),
    }
  }

  @SchemaRoute(EvalConversationDatasetsRoutes.deleteOne, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_DELETE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationDataset"],
    activity: { action: "evaluationConversationDataset.delete" },
  })
  async deleteOne(
    @Req() request: EndpointRequestWithEvaluationConversationDataset,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.deleteOne>> {
    await this.datasetsService.deleteDataset({
      connectScope: getRequiredConnectScope(request),
      datasetId: request.evaluationConversationDataset.id,
    })
    return { data: { success: true } }
  }

  @SchemaRoute(EvalConversationDatasetsRoutes.createRecord, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationDataset"],
    activity: { action: "evaluationConversationDataset.createRecord" },
  })
  async createRecord(
    @Req() request: EndpointRequestWithEvaluationConversationDataset,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.createRecord>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.createRecord>> {
    await this.datasetsService.createRecord({
      connectScope: getRequiredConnectScope(request),
      datasetId: request.evaluationConversationDataset.id,
      origin: "manual",
      fields: {
        input: payload.input,
        expectedOutput: payload.expectedOutput,
        subsetId: payload.subsetId ?? null,
      },
    })
    return { data: { success: true } }
  }

  @SchemaRoute(EvalConversationDatasetsRoutes.createRecords, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationDataset"],
    activity: { action: "evaluationConversationDataset.createRecords" },
  })
  async createRecords(
    @Req() request: EndpointRequestWithEvaluationConversationDataset,
    @RouteInput() {
      payload,
    }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.createRecords>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.createRecords>> {
    await this.datasetsService.createRecords({
      connectScope: getRequiredConnectScope(request),
      datasetId: request.evaluationConversationDataset.id,
      origin: "manual",
      records: payload.records,
      subsetId: payload.subsetId ?? null,
    })
    return { data: { success: true } }
  }

  @SchemaRoute(EvalConversationDatasetsRoutes.updateRecord, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationDataset"],
    activity: { action: "evaluationConversationDataset.updateRecord" },
  })
  async updateRecord(
    @Req() request: EndpointRequestWithEvaluationConversationDataset,
    @RouteInput() {
      params,
      payload,
    }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.updateRecord>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.updateRecord>> {
    await this.datasetsService.updateRecord({
      connectScope: getRequiredConnectScope(request),
      datasetId: request.evaluationConversationDataset.id,
      recordId: params.recordId,
      // No subset in the body leaves the record where it is.
      fields: {
        input: payload.input,
        expectedOutput: payload.expectedOutput,
        subsetId: payload.subsetId,
      },
    })
    return { data: { success: true } }
  }

  /** A record or a subset of another dataset is not found, and nothing moves. */
  @SchemaRoute(EvalConversationDatasetsRoutes.moveRecords, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationDataset"],
    activity: { action: "evaluationConversationDataset.moveRecords" },
    status: 200,
  })
  async moveRecords(
    @Req() request: EndpointRequestWithEvaluationConversationDataset,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.moveRecords>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.moveRecords>> {
    await this.datasetsService.moveRecords({
      connectScope: getRequiredConnectScope(request),
      datasetId: request.evaluationConversationDataset.id,
      recordIds: payload.recordIds,
      subsetId: payload.subsetId,
    })
    return { data: { success: true } }
  }

  /**
   * A record of another dataset is not found, a record whose texts changed since the person read
   * them is a conflict, and no status changes.
   */
  @SchemaRoute(EvalConversationDatasetsRoutes.setRecordsStatus, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationDataset"],
    activity: { action: "evaluationConversationDataset.setRecordsStatus" },
    status: 200,
  })
  async setRecordsStatus(
    @Req() request: EndpointRequestWithEvaluationConversationDataset,
    @RouteInput() {
      payload,
    }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.setRecordsStatus>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.setRecordsStatus>> {
    await this.datasetsService.setRecordsStatus({
      connectScope: getRequiredConnectScope(request),
      datasetId: request.evaluationConversationDataset.id,
      records: payload.records,
      status: payload.status,
    })
    return { data: { success: true } }
  }

  @SchemaRoute(EvalConversationDatasetsRoutes.deleteRecord, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationDataset"],
    activity: { action: "evaluationConversationDataset.deleteRecord" },
  })
  async deleteRecord(
    @Req() request: EndpointRequestWithEvaluationConversationDataset,
    @RouteInput() { params }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.deleteRecord>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.deleteRecord>> {
    await this.datasetsService.deleteRecord({
      connectScope: getRequiredConnectScope(request),
      datasetId: request.evaluationConversationDataset.id,
      recordId: params.recordId,
    })
    return { data: { success: true } }
  }

  /** A dataset of another project is not found, as one that does not exist. */
  @SchemaRoute(EvalConversationDatasetsRoutes.createSubset, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationDataset"],
    activity: { action: "evaluationConversationDataset.createSubset" },
  })
  async createSubset(
    @Req() request: EndpointRequestWithEvaluationConversationDataset,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.createSubset>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.createSubset>> {
    const subset = await this.datasetsService.createSubset({
      connectScope: getRequiredConnectScope(request),
      datasetId: request.evaluationConversationDataset.id,
      name: payload.name,
    })
    return { data: toConversationDatasetSubsetDto({ subset, recordCount: 0 }) }
  }

  /** A subset of another dataset is not found, as one that does not exist. */
  @SchemaRoute(EvalConversationDatasetsRoutes.renameSubset, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationDataset"],
    activity: { action: "evaluationConversationDataset.renameSubset" },
  })
  async renameSubset(
    @Req() request: EndpointRequestWithEvaluationConversationDataset,
    @RouteInput() {
      params,
      payload,
    }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.renameSubset>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.renameSubset>> {
    const renamed = await this.datasetsService.renameSubset({
      connectScope: getRequiredConnectScope(request),
      datasetId: request.evaluationConversationDataset.id,
      subsetId: params.subsetId,
      name: payload.name,
    })
    return { data: toConversationDatasetSubsetDto(renamed) }
  }

  /**
   * Deletes the subset and the runs that asked it, and its records or not: the dataset's delete
   * permission, which deletes runs too. A subset to move the records to of another dataset is not
   * found.
   */
  @SchemaRoute(EvalConversationDatasetsRoutes.deleteSubset, {
    permission: { key: EVALUATION_CONVERSATION_DATASET_DELETE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationDataset"],
    activity: { action: "evaluationConversationDataset.deleteSubset" },
  })
  async deleteSubset(
    @Req() request: EndpointRequestWithEvaluationConversationDataset,
    @RouteInput() {
      params,
      query,
    }: SchemaRouteInput<typeof EvalConversationDatasetsRoutes.deleteSubset>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationDatasetsRoutes.deleteSubset>> {
    await this.datasetsService.deleteSubset({
      connectScope: getRequiredConnectScope(request),
      datasetId: request.evaluationConversationDataset.id,
      subsetId: params.subsetId,
      records: subsetRecordsOnDeleteOf(query),
    })
    return { data: { success: true } }
  }
}
