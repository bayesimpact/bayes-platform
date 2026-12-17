import { Module } from "@nestjs/common"
import { TypeOrmModule } from "@nestjs/typeorm"
import { AgentContextResolver } from "@/common/context/resolvers/agent-context.resolver"
import { McpServerContextResolver } from "@/common/context/resolvers/mcp-server-context.resolver"
import { OrganizationContextResolver } from "@/common/context/resolvers/organization-context.resolver"
import { ProjectContextResolver } from "@/common/context/resolvers/project-context.resolver"
import { ResourceContextGuard } from "@/common/context/resource-context.guard"
import { EncryptionService } from "@/common/encryption/encryption.service"
import { AppConfigModule } from "@/config/app-config.module"
import { Agent } from "@/domains/agents/agent.entity"
import { AuthModule } from "@/domains/auth/auth.module"
import { OrganizationsModule } from "@/domains/organizations/organizations.module"
import { Project } from "@/domains/projects/project.entity"
import { RbacModule } from "@/domains/rbac/rbac.module"
import { UsersModule } from "@/domains/users/users.module"
import { McpModule } from "@/external/mcp"
import { AgentMcpServer } from "./agent-mcp-server.entity"
import { AgentMcpServerRepository } from "./agent-mcp-server.repository"
import { BuiltInMcpServersService } from "./built-in/built-in-mcp-servers.service"
import { McpServer } from "./mcp-server.entity"
import { McpServerRepository } from "./mcp-server.repository"
import { McpServersController } from "./mcp-servers.controller"
import { McpServersService } from "./mcp-servers.service"
import { McpOauthService } from "./oauth/mcp-oauth.service"

@Module({
  imports: [
    TypeOrmModule.forFeature([McpServer, AgentMcpServer, Project, Agent]),
    AppConfigModule,

    OrganizationsModule,
    UsersModule,
    AuthModule,
    RbacModule,
    McpModule,
  ],
  providers: [
    McpServersService,
    AgentMcpServerRepository,
    McpServerRepository,
    McpOauthService,
    BuiltInMcpServersService,
    EncryptionService,
    ResourceContextGuard,
    OrganizationContextResolver,
    ProjectContextResolver,
    AgentContextResolver,
    McpServerContextResolver,
  ],
  controllers: [McpServersController],
  exports: [McpServersService, McpOauthService, BuiltInMcpServersService, AgentMcpServerRepository],
})
export class McpServersModule {}
