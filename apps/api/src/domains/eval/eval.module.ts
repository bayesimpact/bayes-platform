import { Module } from "@nestjs/common"
import { EvaluationContextModule } from "@/common/context/evaluation-context.module"
import { ResourceContextModule } from "@/common/context/resource-context.module"
import { AgentsModule } from "@/domains/agents/agents.module"
import { ConversationAgentSessionsModule } from "@/domains/agents/conversation-agent-sessions/conversation-agent-sessions.module"
import { AgentMessageFeedbackModule } from "@/domains/agents/shared/agent-session-messages/feedback/agent-message-feedback.module"
import { StreamingModule } from "@/domains/agents/shared/agent-session-messages/streaming/streaming.module"
import { SpeechChatModule } from "@/domains/agents/shared/speech/speech-chat.module"
import { AuthModule } from "@/domains/auth/auth.module"
import { StorageModule } from "@/domains/documents/storage/storage.module"
import { EvaluationsModule } from "@/domains/evaluations/evaluations.module"
import { InvitationsModule } from "@/domains/invitations/invitations.module"
import { OrganizationsModule } from "@/domains/organizations/organizations.module"
import { ProjectsModule } from "@/domains/projects/projects.module"
import { RbacModule } from "@/domains/rbac/rbac.module"
import { ReviewCampaignsModule } from "@/domains/review-campaigns/review-campaigns.module"
import { UsersModule } from "@/domains/users/users.module"
import { EvalAccountController } from "./account/account.controller"
import { EvalAgentsController } from "./agents/agents.controller"
import { EvalConversationMessagesController } from "./conversations/conversation-messages.controller"
import { EvalConversationReplyController } from "./conversations/conversation-reply.controller"
import { EvalConversationSpeechController } from "./conversations/conversation-speech.controller"
import { EvalDocumentsController } from "./documents/documents.controller"
import { EvalConversationDatasetsController } from "./evaluations/conversation/datasets/datasets.controller"
import { EvalJudgeInstructionsController } from "./evaluations/conversation/judge-instructions/judge-instructions.controller"
import { EvalConversationRunSeriesController } from "./evaluations/conversation/run-series/run-series.controller"
import { EvalConversationRunsController } from "./evaluations/conversation/runs/runs.controller"
import { EvalExtractionDatasetsController } from "./evaluations/extraction/datasets/datasets.controller"
import { EvalExtractionRunSeriesController } from "./evaluations/extraction/run-series/run-series.controller"
import { EvalExtractionRunsController } from "./evaluations/extraction/runs/runs.controller"
import { EvalInvitationsController } from "./invitations/invitations.controller"
import { EvalOrganizationsController } from "./organizations/organizations.controller"
import { EvalProjectsController } from "./projects/projects.controller"
import { EvalCampaignInvitationsController } from "./review-campaigns/campaigns/campaign-invitations.controller"
import { EvalReviewCampaignsController } from "./review-campaigns/campaigns/campaigns.controller"
import { EvalMyReviewCampaignsController } from "./review-campaigns/campaigns/my-campaigns.controller"
import { EvalReviewerController } from "./review-campaigns/reviewer/reviewer.controller"
import { EvalReviewerTestCasesController } from "./review-campaigns/reviewer/reviewer-test-cases.controller"
import { EvalTesterController } from "./review-campaigns/tester/tester.controller"
import { EvaluationScheduleRepository } from "./schedules/evaluation-schedule.repository"
import { EvaluationScheduleService } from "./schedules/evaluation-schedule.service"
import { EvaluationSchedulesController } from "./schedules/evaluation-schedules.controller"

/**
 * The evaluation app's own API: the routes of `@bayes-platform/eval-contracts`, each checked with
 * the schemas of its route. The business code stays in the feature domains: a handler calls their
 * exported services.
 */
@Module({
  imports: [
    AuthModule,
    UsersModule,
    RbacModule,
    ResourceContextModule,
    EvaluationContextModule,
    InvitationsModule,
    OrganizationsModule,
    ProjectsModule,
    AgentsModule,
    ConversationAgentSessionsModule,
    StreamingModule,
    AgentMessageFeedbackModule,
    SpeechChatModule,
    StorageModule,
    EvaluationsModule,
    ReviewCampaignsModule,
  ],
  providers: [EvaluationScheduleRepository, EvaluationScheduleService],
  controllers: [
    EvaluationSchedulesController,
    EvalAccountController,
    EvalInvitationsController,
    EvalOrganizationsController,
    EvalProjectsController,
    EvalAgentsController,
    EvalDocumentsController,
    EvalConversationDatasetsController,
    EvalConversationRunsController,
    EvalConversationRunSeriesController,
    EvalJudgeInstructionsController,
    EvalExtractionDatasetsController,
    EvalExtractionRunsController,
    EvalExtractionRunSeriesController,
    EvalReviewCampaignsController,
    EvalMyReviewCampaignsController,
    EvalCampaignInvitationsController,
    EvalReviewerController,
    EvalReviewerTestCasesController,
    EvalTesterController,
    EvalConversationMessagesController,
    EvalConversationReplyController,
    EvalConversationSpeechController,
  ],
})
export class EvalModule {}
