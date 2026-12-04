import { forwardRef, Module } from "@nestjs/common"
import { TypeOrmModule } from "@nestjs/typeorm"
import { AgentContextResolver } from "@/common/context/resolvers/agent-context.resolver"
import { AgentMembershipContextResolver } from "@/common/context/resolvers/agent-membership-context.resolver"
import { OrganizationContextResolver } from "@/common/context/resolvers/organization-context.resolver"
import { ProjectContextResolver } from "@/common/context/resolvers/project-context.resolver"
import { ResourceContextGuard } from "@/common/context/resource-context.guard"
import { ConversationAgentSessionsModule } from "@/domains/agents/conversation-agent-sessions/conversation-agent-sessions.module"
import { ExtractionAgentSessionsModule } from "@/domains/agents/extraction-agent-sessions/extraction-agent-sessions.module"
import { AuthModule } from "@/domains/auth/auth.module"
import { DocumentsModule } from "@/domains/documents/documents.module"
import { StorageModule } from "@/domains/documents/storage/storage.module"
import { DocumentTagsModule } from "@/domains/documents/tags/document-tags.module"
import { McpServersModule } from "@/domains/mcp-servers/mcp-servers.module"
import { OrganizationsModule } from "@/domains/organizations/organizations.module"
import { Project } from "@/domains/projects/project.entity"
import { RbacModule } from "@/domains/rbac/rbac.module"
import { UsersModule } from "@/domains/users/users.module"
import { LlmModule } from "@/external/llm/llm.module"
import { ProjectsModule } from "../projects/projects.module"
import { ResourceLibrariesModule } from "../resource-libraries/resource-libraries.module"
import { Agent } from "./agent.entity"
import { AgentRepository } from "./agent.repository"
import { AgentDuplicationService } from "./agent-duplication.service"
import { AgentsController } from "./agents.controller"
import { AgentsService } from "./agents.service"
import { BaseAgentSessionsService } from "./base-agent-sessions/base-agent-sessions.service"
import { AgentMembershipRepository } from "./memberships/agent-membership.repository"
import { AgentMembershipsController } from "./memberships/agent-memberships.controller"
import { AgentMembershipsService } from "./memberships/agent-memberships.service"
import { AgentSessionCategoriesService } from "./session-categories/agent-session-categories.service"
import { AgentSessionCategory } from "./session-categories/agent-session-category.entity"
import { AgentSessionCategoryRepository } from "./session-categories/agent-session-category.repository"
import { ProjectAgentSessionCategoriesController } from "./session-categories/project-agent-session-categories.controller"
import { ProjectAgentSessionCategoriesService } from "./session-categories/project-agent-session-categories.service"
import { ProjectAgentSessionCategory } from "./session-categories/project-agent-session-category.entity"
import { ProjectAgentSessionCategoryRepository } from "./session-categories/project-agent-session-category.repository"
import { AgentSettingsController } from "./settings/agent-settings.controller"
import { AgentSettings } from "./settings/agent-settings.entity"
import { AgentSettingsModule } from "./settings/agent-settings.module"
import { ConversationFormsModule } from "./shared/conversation-forms/conversation-forms.module"
import { AgentSubAgent } from "./sub-agents/agent-sub-agent.entity"
import { AgentSubAgentRepository } from "./sub-agents/agent-sub-agent.repository"
import { AgentSubAgentsService } from "./sub-agents/agent-sub-agents.service"

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Agent,
      AgentSessionCategory,
      AgentSubAgent,
      ProjectAgentSessionCategory,
      Project,
      AgentSettings,
    ]),
    forwardRef(() => AgentSettingsModule),
    RbacModule,
    LlmModule,

    OrganizationsModule,
    forwardRef(() => ProjectsModule),
    UsersModule,
    AuthModule,
    forwardRef(() => DocumentsModule),
    forwardRef(() => DocumentTagsModule),
    StorageModule,
    forwardRef(() => ResourceLibrariesModule),
    forwardRef(() => ConversationAgentSessionsModule),
    forwardRef(() => ExtractionAgentSessionsModule),
    ConversationFormsModule,
    McpServersModule,
  ],
  providers: [
    AgentsService,
    AgentDuplicationService,
    AgentRepository,
    AgentSessionCategoryRepository,
    AgentSubAgentRepository,
    AgentSessionCategoriesService,
    AgentSubAgentsService,
    ProjectAgentSessionCategoriesService,
    ProjectAgentSessionCategoryRepository,
    BaseAgentSessionsService,
    AgentMembershipsService,
    AgentMembershipRepository,
    ResourceContextGuard,
    OrganizationContextResolver,
    ProjectContextResolver,
    AgentContextResolver,
    AgentMembershipContextResolver,
  ],
  controllers: [
    AgentsController,
    AgentSettingsController,
    AgentMembershipsController,
    ProjectAgentSessionCategoriesController,
  ],
  exports: [
    AgentsService,
    AgentDuplicationService,
    AgentRepository,
    AgentSessionCategoryRepository,
    AgentSessionCategoriesService,
    forwardRef(() => AgentSettingsModule),
    AgentMembershipsService,
    AgentSubAgentsService,
  ],
})
export class AgentsModule {}
