import { BullModule } from "@nestjs/bullmq"
import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common"
import { ConfigModule, ConfigService } from "@nestjs/config"
import { TypeOrmModule } from "@nestjs/typeorm"
import { WorkspaceModelsModule } from "@/external/llm/workspace-models/workspace-models.module"
import { getBullMqConnection } from "./bullmq.config"
import { DiagnosticsModule } from "./common/diagnostics/diagnostics.module"
import { HealthModule } from "./common/health/health.module"
import { RequestLoggerMiddleware } from "./common/middleware/request-logger.middleware"
import { TransactionModule } from "./common/transaction/transaction.module"
import typeorm from "./config/typeorm"
import { AgentsModule } from "./domains/agents/agents.module"
import { ConversationAgentSessionsModule } from "./domains/agents/conversation-agent-sessions/conversation-agent-sessions.module"
import { AgentCsvExtractionRunsModule } from "./domains/agents/csv-extraction-runs/agent-csv-extraction-runs.module"
import { ExtractionAgentSessionsModule } from "./domains/agents/extraction-agent-sessions/extraction-agent-sessions.module"
import { AgentMemoriesModule } from "./domains/agents/memories/agent-memories.module"
import { AgentMessageFeedbackModule } from "./domains/agents/shared/agent-session-messages/feedback/agent-message-feedback.module"
import { StreamingModule } from "./domains/agents/shared/agent-session-messages/streaming/streaming.module"
import { PlaygroundSpeechModule } from "./domains/agents/shared/speech/playground-speech.module"
import { AgentsAnalyticsModule } from "./domains/analytics/agents-analytics/agents-analytics.module"
import { ProjectsAnalyticsModule } from "./domains/analytics/projects-analytics/projects-analytics.module"
import { AppsModule } from "./domains/apps/apps.module"
import { AuthModule } from "./domains/auth/auth.module"
import { BackofficeModule } from "./domains/backoffice/backoffice.module"
import { DeskModule } from "./domains/desk/desk.module"
import { DocumentsModule } from "./domains/documents/documents.module"
import { StorageModule } from "./domains/documents/storage/storage.module"
import { DocumentTagsModule } from "./domains/documents/tags/document-tags.module"
import { EvalModule } from "./domains/eval/eval.module"
import { EvaluationsModule } from "./domains/evaluations/evaluations.module"
import { InvitationsModule } from "./domains/invitations/invitations.module"
import { MaintenanceJobsModule } from "./domains/maintenance-jobs/maintenance-jobs.module"
import { McpEndpointModule } from "./domains/mcp-endpoint/mcp-endpoint.module"
import { MeModule } from "./domains/me/me.module"
import { OAuthModule } from "./domains/oauth/oauth.module"
import { OrganizationsModule } from "./domains/organizations/organizations.module"
import { ProjectsModule } from "./domains/projects/projects.module"
import { AgentEmbedConfigsManagementModule } from "./domains/public-chat/agent-embed-configs/agent-embed-configs-management.module"
import { PublicChatModule } from "./domains/public-chat/public-chat.module"
import { RbacModule } from "./domains/rbac/rbac.module"
import { ResourceLibrariesModule } from "./domains/resource-libraries/resource-libraries.module"
import { ReviewCampaignsModule } from "./domains/review-campaigns/review-campaigns.module"
import { TermsComplianceModule } from "./domains/terms-compliance/terms-compliance.module"
import { UsersModule } from "./domains/users/users.module"

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [typeorm],
    }),
    BullModule.forRootAsync({
      useFactory: () => ({ connection: getBullMqConnection() }),
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => configService.get("typeorm")(),
    }),
    TransactionModule,
    WorkspaceModelsModule,
    AgentEmbedConfigsManagementModule,
    AgentMessageFeedbackModule,
    AgentsAnalyticsModule,
    AgentCsvExtractionRunsModule,
    AgentMemoriesModule,
    AgentsModule,
    AppsModule,
    AuthModule,
    BackofficeModule,
    MaintenanceJobsModule,
    ConversationAgentSessionsModule,
    PlaygroundSpeechModule,
    DeskModule,
    EvalModule,
    DiagnosticsModule,
    HealthModule,
    DocumentsModule,
    DocumentTagsModule,
    EvaluationsModule,
    ExtractionAgentSessionsModule,
    InvitationsModule,
    McpEndpointModule,
    MeModule,
    OAuthModule,
    OrganizationsModule,
    OrganizationsModule,
    ProjectsAnalyticsModule,
    ProjectsModule,
    ProjectsModule,
    PublicChatModule,
    RbacModule,
    ResourceLibrariesModule,
    ReviewCampaignsModule,
    StorageModule,
    StreamingModule,
    TermsComplianceModule,
    UsersModule,
    UsersModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes("*")
  }
}
