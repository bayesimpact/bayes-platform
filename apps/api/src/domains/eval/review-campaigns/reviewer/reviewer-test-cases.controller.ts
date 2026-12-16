import { EvalReviewerTestCasesRoutes } from "@bayes-platform/eval-contracts"
import { Controller, ForbiddenException, Req } from "@nestjs/common"
import type { EndpointRequestWithAgentSessionInCampaign } from "@/common/context/request.interface"
import { getRequiredConnectScope } from "@/common/context/request-context.helpers"
import { AUTH_ERRORS } from "@/common/errors/auth-errors"
import { RouteInput } from "@/common/schema-route/route-input.decorator"
import { SchemaRoute } from "@/common/schema-route/schema-route.decorator"
import type {
  SchemaRouteInput,
  SchemaRouteOptions,
  SchemaRouteResponse,
} from "@/common/schema-route/schema-route.types"
import { attachTrackedActivity } from "@/domains/activities/attach-tracked-activity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationTestCasesService } from "@/domains/evaluations/conversation/test-cases/evaluation-conversation-test-cases.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { PermissionService } from "@/domains/rbac/permission.service"
import {
  EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  REVIEW_CAMPAIGN_REVIEWER_SESSION_READ_PERMISSION,
} from "@/domains/rbac/rbac.constants"
import { assertReviewCampaignIsNotDraft } from "@/domains/review-campaigns/review-campaign-status"

/** The right to read the session, on its campaign. The right on the datasets is checked after. */
const REVIEWED_SESSION = {
  permission: { key: REVIEW_CAMPAIGN_REVIEWER_SESSION_READ_PERMISSION, on: "review_campaign" },
  context: ["organization", "project", "agentSessionInCampaign"],
} as const satisfies SchemaRouteOptions

/**
 * Saves a reply of a tester's session as a test case of a conversation dataset. Each route asks
 * for two rights: reading the session as a reviewer of its campaign, and changing the datasets of
 * the campaign's project. The message must belong to the session of the route.
 *
 * `EvaluationConversationTestCasesController` serves the same steps to the Studio, for the
 * caller's own conversations and those of a safety reviewer.
 */
@Controller()
export class EvalReviewerTestCasesController {
  constructor(
    private readonly testCasesService: EvaluationConversationTestCasesService,
    private readonly permissionService: PermissionService,
  ) {}

  @SchemaRoute(EvalReviewerTestCasesRoutes.createOne, {
    ...REVIEWED_SESSION,
    activity: { action: "reviewCampaignTestCase.create" },
  })
  async createOne(
    @Req() request: EndpointRequestWithAgentSessionInCampaign,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalReviewerTestCasesRoutes.createOne>,
  ): Promise<SchemaRouteResponse<typeof EvalReviewerTestCasesRoutes.createOne>> {
    await this.assertCanSaveTestCase(request)
    if (payload.datasetId === null) {
      await this.assertProjectPermission(request, EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION)
    }
    const testCase = await this.testCasesService.createTestCase({
      connectScope: getRequiredConnectScope(request),
      userId: request.user.id,
      agentMessageId: null,
      origin: "review_campaign",
      ...payload,
    })
    return { data: testCase }
  }

  // The drafting routes read a tester's conversation: each read is logged in the activity journal
  // with the session, as the Studio's are.

  @SchemaRoute(EvalReviewerTestCasesRoutes.draftInput, {
    ...REVIEWED_SESSION,
    activity: { action: "reviewCampaignTestCase.draftInput", entityFrom: "agentSession" },
  })
  async draftInput(
    @Req() request: EndpointRequestWithAgentSessionInCampaign,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalReviewerTestCasesRoutes.draftInput>,
  ): Promise<SchemaRouteResponse<typeof EvalReviewerTestCasesRoutes.draftInput>> {
    await this.assertCanSaveTestCase(request)
    const { draft } = await this.testCasesService.draftInput({
      ...this.answerReferenceOf(request, payload.agentMessageId),
      inputMode: payload.inputMode,
    })
    this.trackSession(request)
    return { data: draft }
  }

  @SchemaRoute(EvalReviewerTestCasesRoutes.draftExpectedOutput, {
    ...REVIEWED_SESSION,
    activity: { action: "reviewCampaignTestCase.draftExpectedOutput", entityFrom: "agentSession" },
  })
  async draftExpectedOutput(
    @Req() request: EndpointRequestWithAgentSessionInCampaign,
    @RouteInput() {
      payload,
    }: SchemaRouteInput<typeof EvalReviewerTestCasesRoutes.draftExpectedOutput>,
  ): Promise<SchemaRouteResponse<typeof EvalReviewerTestCasesRoutes.draftExpectedOutput>> {
    await this.assertCanSaveTestCase(request)
    const { draft } = await this.testCasesService.draftExpectedOutput({
      ...this.answerReferenceOf(request, payload.agentMessageId),
      comment: payload.comment,
    })
    this.trackSession(request)
    return { data: { expectedOutput: draft } }
  }

  @SchemaRoute(EvalReviewerTestCasesRoutes.anonymize, {
    ...REVIEWED_SESSION,
    activity: { action: "reviewCampaignTestCase.anonymize", entityFrom: "agentSession" },
  })
  async anonymize(
    @Req() request: EndpointRequestWithAgentSessionInCampaign,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalReviewerTestCasesRoutes.anonymize>,
  ): Promise<SchemaRouteResponse<typeof EvalReviewerTestCasesRoutes.anonymize>> {
    await this.assertCanSaveTestCase(request)
    const { draft } = await this.testCasesService.anonymize({
      ...this.answerReferenceOf(request, payload.agentMessageId),
      text: payload.text,
    })
    this.trackSession(request)
    return { data: { text: draft } }
  }

  /** Reading the sessions of a closed campaign stays open, so saving from them does too. */
  private async assertCanSaveTestCase(
    request: EndpointRequestWithAgentSessionInCampaign,
  ): Promise<void> {
    await this.assertProjectPermission(request, EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION)
    assertReviewCampaignIsNotDraft(request.reviewCampaign)
  }

  private async assertProjectPermission(
    request: EndpointRequestWithAgentSessionInCampaign,
    permission:
      | typeof EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION
      | typeof EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  ): Promise<void> {
    const isAllowed = await this.permissionService.has(request.user.id, permission, {
      type: "project",
      id: request.project.id,
    })
    if (!isAllowed) throw new ForbiddenException(AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
  }

  /** The answer, which must be one of the session the permission guard checked. */
  private answerReferenceOf(
    request: EndpointRequestWithAgentSessionInCampaign,
    agentMessageId: string,
  ) {
    return {
      connectScope: getRequiredConnectScope(request),
      userId: request.user.id,
      agentMessageId,
      authorizedSessionId: request.agentSessionInCampaign.sessionId,
    }
  }

  private trackSession(request: EndpointRequestWithAgentSessionInCampaign): void {
    attachTrackedActivity(request, {
      entityFrom: "agentSession",
      entityId: request.agentSessionInCampaign.sessionId,
    })
  }
}
