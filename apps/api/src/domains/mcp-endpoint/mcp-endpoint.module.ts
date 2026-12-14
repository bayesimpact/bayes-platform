import { Module } from "@nestjs/common"
import { ActivitiesModule } from "@/domains/activities/activities.module"
import { AgentsModule } from "@/domains/agents/agents.module"
import { EvaluationsModule } from "@/domains/evaluations/evaluations.module"
import { OAuthModule } from "@/domains/oauth/oauth.module"
import { ProjectsModule } from "@/domains/projects/projects.module"
import { RbacModule } from "@/domains/rbac/rbac.module"
import { ResourceLibrariesModule } from "@/domains/resource-libraries/resource-libraries.module"
import { UsersModule } from "@/domains/users/users.module"
import { McpAgentToolsService } from "./mcp-agent-tools.service"
import { McpEndpointController } from "./mcp-endpoint.controller"
import { McpEvaluationToolsService } from "./mcp-evaluation-tools.service"
import { McpProtectedResourceController } from "./mcp-protected-resource.controller"
import { McpResourceLibraryToolsService } from "./mcp-resource-library-tools.service"

/**
 * The platform's own MCP server, for MCP clients that create, change and evaluate agents, and
 * manage resource libraries.
 */
@Module({
  imports: [
    ActivitiesModule,
    AgentsModule,
    EvaluationsModule,
    OAuthModule,
    ProjectsModule,
    RbacModule,
    ResourceLibrariesModule,
    UsersModule,
  ],
  controllers: [McpEndpointController, McpProtectedResourceController],
  providers: [McpAgentToolsService, McpEvaluationToolsService, McpResourceLibraryToolsService],
})
export class McpEndpointModule {}
