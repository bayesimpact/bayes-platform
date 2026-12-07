import { Module } from "@nestjs/common"
import { TypeOrmModule } from "@nestjs/typeorm"
import { Agent } from "@/domains/agents/agent.entity"
import { AgentRepository } from "@/domains/agents/agent.repository"
import { AgentConversationReviewersModule } from "@/domains/agents/conversation-reviewers/agent-conversation-reviewers.module"
import { AgentMembershipRepository } from "@/domains/agents/memberships/agent-membership.repository"
import { AgentMembershipsService } from "@/domains/agents/memberships/agent-memberships.service"
import { AgentSettingsRepository } from "@/domains/agents/settings/agent-settings.repository"
import { AuthModule } from "@/domains/auth/auth.module"
import { DocumentTagRepository } from "@/domains/documents/tags/document-tag.repository"
import { FeatureFlag } from "@/domains/feature-flags/feature-flag.entity"
import { AgentMcpServerRepository } from "@/domains/mcp-servers/agent-mcp-server.repository"
import { OrganizationMembershipRepository } from "@/domains/organizations/memberships/organization-membership.repository"
import { OrganizationMembershipsService } from "@/domains/organizations/memberships/organization-memberships.service"
import { Organization } from "@/domains/organizations/organization.entity"
import { ProjectMembershipRepository } from "@/domains/projects/memberships/project-membership.repository"
import { ProjectMembershipsService } from "@/domains/projects/memberships/project-memberships.service"
import { Project } from "@/domains/projects/project.entity"
import { PublicChatModule } from "@/domains/public-chat/public-chat.module"
import { RbacModule } from "@/domains/rbac/rbac.module"
import { ReviewCampaignMembershipRepository } from "@/domains/review-campaigns/memberships/review-campaign-membership.repository"
import { ReviewCampaignMembershipsService } from "@/domains/review-campaigns/memberships/review-campaign-memberships.service"
import { User } from "@/domains/users/user.entity"
import { UsersModule } from "@/domains/users/users.module"
import { LlmModule } from "@/external/llm/llm.module"
import { WorkspaceModelsModule } from "@/external/llm/workspace-models/workspace-models.module"
import { BackofficeController } from "./backoffice.controller"
import { BackofficeGuard } from "./backoffice.guard"
import { BackofficeService } from "./backoffice.service"
import { BackofficeAgentRepository } from "./backoffice-agent.repository"
import { BackofficeWorkspaceModelsController } from "./backoffice-workspace-models.controller"

@Module({
  imports: [
    TypeOrmModule.forFeature([Organization, Project, FeatureFlag, User, Agent]),

    UsersModule,
    AuthModule,
    RbacModule,
    AgentConversationReviewersModule,
    WorkspaceModelsModule,
    // Exports AgentEmbedConfigsService, which the agent's page reads.
    PublicChatModule,
    LlmModule,
  ],
  controllers: [BackofficeController, BackofficeWorkspaceModelsController],
  providers: [
    BackofficeService,
    BackofficeGuard,
    OrganizationMembershipRepository,
    OrganizationMembershipsService,
    ProjectMembershipRepository,
    ProjectMembershipsService,
    AgentMembershipRepository,
    AgentMembershipsService,
    AgentRepository,
    BackofficeAgentRepository,
    AgentSettingsRepository,
    AgentMcpServerRepository,
    DocumentTagRepository,
    ReviewCampaignMembershipRepository,
    ReviewCampaignMembershipsService,
  ],
})
export class BackofficeModule {}
