import type {
  ExtractionAgentSessionDto,
  ExtractionAgentSessionStatusChangedEventDto,
  ExtractionAgentSessionSummaryDto,
  ExtractionAgentSessionsRoutes,
} from "@bayes-platform/api-contracts"
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"
import { filter, map, type Observable } from "rxjs"
import type {
  EndpointRequestWithAgent,
  EndpointRequestWithAgentSession,
  EndpointRequestWithDocument,
} from "@/common/context/request.interface"
import { getRequiredConnectScope } from "@/common/context/request-context.helpers"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"
import { toDocumentDto } from "@/domains/documents/documents.helpers"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { DocumentsService } from "@/domains/documents/documents.service"
import { telemetryTraceUrl } from "@/external/llm/telemetry"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { BaseAgentSessionsService } from "../base-agent-sessions/base-agent-sessions.service"
import type { BaseAgentSessionType } from "../base-agent-sessions/base-agent-sessions.types"
import type { ExtractionAgentSession } from "./extraction-agent-session.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ExtractionAgentSessionStatusStreamService } from "./extraction-agent-session-status-stream.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ExtractionAgentSessionsService } from "./extraction-agent-sessions.service"

/** The route sets the subclasses still serve: the live ones are gone, the Desk serves its own. */
type Routes = (typeof ExtractionAgentSessionsRoutes)["playground"]

/**
 * Base of the live and playground extraction session controllers. Each subclass serves one run
 * type on its own route set and checks its own permissions, and the handlers here only ever see
 * runs of that type, so a live permission never opens a playground run.
 *
 * This class declares no routes and no guards and is not registered in the module.
 * `@Injectable()` only makes TypeScript emit the constructor metadata the subclasses inherit for
 * dependency injection.
 */
@Injectable()
export abstract class ExtractionAgentSessionsController {
  protected abstract readonly type: BaseAgentSessionType

  constructor(
    private readonly configService: ConfigService,
    private readonly extractionAgentSessionsService: ExtractionAgentSessionsService,
    private readonly baseAgentSessionsService: BaseAgentSessionsService,
    private readonly sessionStatusStreamService: ExtractionAgentSessionStatusStreamService,
    private readonly agentSettingsService: AgentSettingsService,
    private readonly documentsService: DocumentsService,
  ) {}

  protected async handleExecuteOne(
    request: EndpointRequestWithAgent,
    { documentId, agentSettingsRevision }: Routes["executeOne"]["request"]["payload"],
  ): Promise<Routes["executeOne"]["response"]> {
    // `agent_settings.revision` is a Postgres `integer`; anything outside its 32-bit signed range
    // reaches TypeORM as-is and produces a driver error instead of a clean rejection here.
    if (
      agentSettingsRevision !== undefined &&
      !(
        Number.isInteger(agentSettingsRevision) &&
        agentSettingsRevision > 0 &&
        agentSettingsRevision <= 2147483647
      )
    ) {
      throw new ForbiddenException("Settings version must be an integer")
    }
    if (agentSettingsRevision !== undefined && this.type !== "playground") {
      throw new ForbiddenException(
        "Choosing a settings version is only available in the playground",
      )
    }

    const connectScope = getRequiredConnectScope(request)
    await this.assertRunDocument(request, documentId)
    const agentSettings = await this.resolveAgentSettings({
      connectScope,
      agentId: request.agent.id,
      revision: agentSettingsRevision,
    })
    const run = await this.extractionAgentSessionsService.executeExtraction({
      connectScope,
      agent: request.agent,
      agentSettings,
      userId: request.user.id,
      documentId,
      type: this.type,
    })
    return { data: { runId: run.id } }
  }

  /**
   * The document a run reads is one the caller may read. A live run, open to every member, reads
   * only a file its caller uploaded for a run: the project's other documents sit behind
   * `document.read`, and a colleague's upload is theirs. Only the playground routes, for admins
   * and owners, may run on any document of the project. Anything else answers 404, as if absent.
   */
  private async assertRunDocument(
    request: EndpointRequestWithAgent,
    documentId: string,
  ): Promise<void> {
    const document = await this.documentsService.findById({
      connectScope: getRequiredConnectScope(request),
      documentId,
    })
    const isCallerUpload =
      document?.sourceType === "extraction" && document.userId === request.user.id
    if (!document || (this.type !== "playground" && !isCallerUpload)) {
      throw new NotFoundException(`Document ${documentId} not found`)
    }
  }

  /**
   * Settings the run is pinned to, which is what its worker will use.
   *
   * A playground run with no explicit revision uses the draft when there is one. The extraction
   * screen renders before its settings history has loaded, so the client cannot always name a
   * revision, and defaulting that window to the published one would run a version the picker does
   * not claim. A live run keeps using the revision in production; it can never reach here with
   * a revision, that is rejected in the handler.
   */
  private async resolveAgentSettings({
    connectScope,
    agentId,
    revision,
  }: {
    connectScope: RequiredConnectScope
    agentId: string
    revision: number | undefined
  }): Promise<AgentSettings> {
    if (revision === undefined) {
      return this.type === "playground"
        ? this.agentSettingsService.getLatest({ connectScope, agentId })
        : this.agentSettingsService.getProduction({ connectScope, agentId })
    }

    const agentSettings = await this.agentSettingsService.get({ connectScope, agentId, revision })
    if (!agentSettings) {
      throw new NotFoundException(`Version ${revision} not found for agent ${agentId}`)
    }
    if (agentSettings.isArchived) {
      throw new UnprocessableEntityException(`Version ${revision} is archived and cannot be run`)
    }
    return agentSettings
  }

  protected handleStreamSessionStatus(
    request: EndpointRequestWithAgent,
  ): Observable<ExtractionAgentSessionStatusChangedEventDto> {
    const connectScope = getRequiredConnectScope(request)
    return this.sessionStatusStreamService.events$.pipe(
      filter(
        (event) =>
          event.organizationId === connectScope.organizationId &&
          event.projectId === connectScope.projectId &&
          event.agentId === request.agent.id &&
          // A run is its creator's: a colleague's run, or one of the other type, is not followed.
          event.runType === this.type &&
          event.userId === request.user.id,
      ),
      map((event) => ({ ...event, data: JSON.stringify(event) })),
    )
  }

  protected async handleGetAll(
    request: EndpointRequestWithAgent,
  ): Promise<Routes["getAll"]["response"]> {
    const agentSessions = await this.extractionAgentSessionsService.listRuns({
      connectScope: getRequiredConnectScope(request),
      userId: request.user.id,
      agentId: request.agent.id,
      type: this.type,
    })
    return { data: agentSessions.map(toSummaryDto(this.configService, this.type)) }
  }

  protected async handleGetOne(
    request: EndpointRequestWithAgentSession<ExtractionAgentSession>,
  ): Promise<Routes["getOne"]["response"]> {
    if (request.agentSession.type !== this.type) throw new NotFoundException()

    return { data: toDto(this.configService, this.type)(request.agentSession) }
  }

  protected async handleDeleteOne(
    request: EndpointRequestWithAgentSession<ExtractionAgentSession>,
  ): Promise<Routes["deleteOne"]["response"]> {
    if (request.agentSession.type !== this.type) throw new NotFoundException()

    await this.baseAgentSessionsService.deleteAgentSession({
      agentType: "extraction",
      agentId: request.agent.id,
      agentSession: request.agentSession,
    })
    return { data: { success: true } }
  }

  // The document an extraction run reads is uploaded here rather than through the project
  // documents routes: those are for admins and owners, while a live run is open to every member.
  // The browser presigns, PUTs the bytes to the returned URL, then confirms.
  protected async handlePresignDocument(
    request: EndpointRequestWithAgent,
    { file }: Routes["presignDocument"]["request"]["payload"],
  ): Promise<Routes["presignDocument"]["response"]> {
    if (!file) {
      throw new UnprocessableEntityException("A file is required.")
    }

    const presigned = await this.documentsService.presignUpload({
      connectScope: getRequiredConnectScope(request),
      file,
      sourceType: "extraction",
      userId: request.user.id,
    })
    return { data: presigned }
  }

  protected async handleConfirmDocument(
    request: EndpointRequestWithAgent,
    { documentId }: Routes["confirmDocument"]["request"]["payload"],
  ): Promise<Routes["confirmDocument"]["response"]> {
    if (!documentId) {
      throw new UnprocessableEntityException("A document ID is required.")
    }

    const connectScope = getRequiredConnectScope(request)
    const document = await this.documentsService.findById({ connectScope, documentId })
    // A member may only complete an upload they started; anything else is not theirs to confirm.
    if (!document || document.sourceType !== "extraction" || document.userId !== request.user.id) {
      throw new NotFoundException(`Document ${documentId} not found`)
    }
    await this.documentsService.markAsUploaded({ connectScope, documentId })
    return { data: toDocumentDto(document) }
  }

  protected async handleListMyDocuments(
    request: EndpointRequestWithAgent,
  ): Promise<Routes["listMyDocuments"]["response"]> {
    const documents = await this.documentsService.listExtractionDocumentsForUser({
      connectScope: getRequiredConnectScope(request),
      userId: request.user.id,
    })
    return { data: documents.map(toDocumentDto) }
  }

  // The project documents route deletes any document and stays with admins and owners. Here a
  // caller removes only a document they uploaded for a run; any other answers 404, as if absent.
  protected async handleDeleteMyDocument(
    request: EndpointRequestWithAgent & EndpointRequestWithDocument,
  ): Promise<Routes["deleteMyDocument"]["response"]> {
    const { document } = request
    if (document.sourceType !== "extraction" || document.userId !== request.user.id) {
      throw new NotFoundException(`Document ${document.id} not found`)
    }
    await this.documentsService.deleteDocument({
      connectScope: getRequiredConnectScope(request),
      documentId: document.id,
    })
    return { data: { success: true } }
  }
}

function toSummaryDto(configService: ConfigService, agentSessionType: BaseAgentSessionType) {
  return (entity: ExtractionAgentSession): ExtractionAgentSessionSummaryDto => {
    const traceUrl =
      agentSessionType === "playground"
        ? telemetryTraceUrl(configService, entity.traceId)
        : undefined
    return {
      id: entity.id,
      agentId: entity.agentId,
      agentRevision: entity.agentSettings.revision,
      documentId: entity.documentId,
      documentFileName: entity.document?.fileName ?? null,
      traceUrl,
      type: entity.type,
      status: entity.status,
      createdAt: entity.createdAt.getTime(),
      updatedAt: entity.updatedAt.getTime(),
    }
  }
}

function toDto(configService: ConfigService, agentSessionType: BaseAgentSessionType) {
  return (entity: ExtractionAgentSession): ExtractionAgentSessionDto => {
    return {
      ...toSummaryDto(configService, agentSessionType)(entity),
      result: entity.result,
      errorCode: entity.errorCode,
      errorDetails: entity.errorDetails,
    }
  }
}
