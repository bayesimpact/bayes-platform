import {
  type AgentCreationType,
  type AgentModel,
  type AgentType,
  type PartialUpdateAgentSettingsDto,
  partialUpdateAgentSettingsSchema,
} from "@bayes-platform/api-contracts"
import { Injectable } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"
import { getAppPublicUrl } from "@/config/app-public-url"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ActivitiesService } from "@/domains/activities/activities.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentRepository } from "@/domains/agents/agent.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentDuplicationService } from "@/domains/agents/agent-duplication.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentsService } from "@/domains/agents/agents.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ProjectRepository } from "@/domains/projects/project.repository"
import { canReadAgentSettings } from "@/domains/rbac/agent-settings-access"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { PermissionService } from "@/domains/rbac/permission.service"
import {
  AGENT_CREATE_PERMISSION,
  AGENT_DUPLICATE_PERMISSION,
  AGENT_READ_PERMISSION,
  AGENT_SETTINGS_DRAFT_PUBLISH_PERMISSION,
  AGENT_SETTINGS_DRAFT_UPDATE_PERMISSION,
  PROJECT_READ_PERMISSION,
} from "@/domains/rbac/rbac.constants"

export type McpProject = {
  id: string
  name: string
  organizationId: string
  organizationName: string
  canCreateAgents: boolean
}

/** What create_agent takes: the API gives every setting left out the default of the type. */
export type McpCreateAgentInput = {
  projectId: string
  name: string
  type: AgentCreationType
  instructions?: string
  model?: AgentModel
  greetingMessage?: string
  outputJsonSchema?: Record<string, unknown>
}

export type McpCreatedAgent = {
  id: string
  name: string
  type: AgentType
  projectId: string
  organizationId: string
  /** Always false: a new agent's settings are a draft until the user publishes a version. */
  published: false
  studioUrl: string | null
}

export type McpCreateAgentResult =
  | { ok: true; agent: McpCreatedAgent }
  | { ok: false; error: string }

/** The grantable permission behind update_agent and save_agent_version (ADR 0028). */
export const MCP_AGENT_SETTINGS_PERMISSION = "agent.settings.draft.update"

export type McpAgent = {
  id: string
  name: string
  type: AgentType
  model: string
  /** False while the agent was never published, as a copy: its draft is all it has. */
  published: boolean
  canUpdate: boolean
  canDuplicate: boolean
  studioUrl: string | null
}

export type McpAgentSettingsFields = Pick<
  PartialUpdateAgentSettingsDto,
  "instructions" | "model" | "greetingMessage"
>

/** The draft revision the change went into: the published version does not change. */
export type McpUpdatedAgent = McpAgent & { draftRevision: number }

/**
 * The version save_agent_version made from the draft. It is never in production: a person
 * chooses that version in the studio.
 */
export type McpSavedAgent = McpAgent & {
  savedRevision: number
  savedRevisionIsProduction: false
}

/** A stored version of an agent's settings, as the agents domain returns it. */
type AgentSettingsRecord = Awaited<ReturnType<AgentSettingsService["getById"]>>

/** What a version of an agent says and runs on. */
export type McpAgentVersion = {
  revision: number
  model: string
  instructions: string
  greetingMessage: string | null
}

export type McpAgentRevision = {
  revision: number
  isDraft: boolean
  isProduction: boolean
  name: string | null
  updatedAt: string
}

/**
 * An agent with the settings a client needs before changing or evaluating it: the published
 * version, the draft when the person can see it, and the versions a run can pin.
 */
export type McpAgentDetails = McpAgent & {
  publishedVersion: McpAgentVersion | null
  draft: McpAgentVersion | null
  revisions: McpAgentRevision[]
}

/** Same answer for a missing agent, one outside the grant and one the caller cannot see. */
export const AGENT_NOT_READABLE_ERROR =
  "Agent not found, or you are not allowed to see it. Call list_agents to see the agents you can use."

export type McpResult<Value> = { ok: true; value: Value } | { ok: false; error: string }

/**
 * Who calls a tool: the person, and what they granted the client (ADR 0028).
 * A right needs both: the person holds it now, and granted it on the project.
 */
export type McpCaller = {
  userId: string
  projectIds: string[]
  permissions: string[]
}

/** Same answer for a missing agent, one outside the grant and one the caller cannot change. */
export const AGENT_NOT_FOUND_ERROR =
  "Agent not found, or you are not allowed to change it. Call list_agents to see the agents you can use."

export const NO_DRAFT_TO_SAVE_ERROR =
  "This agent has no draft to save. Change it with update_agent first."

/** Same answer for a missing agent, one outside the grant and one the caller cannot copy. */
export const AGENT_NOT_DUPLICABLE_ERROR =
  "Agent not found, or you are not allowed to duplicate it. Call list_agents to see the agents you can duplicate."

/** Same answer for a missing project, one outside the grant and one the caller cannot create agents in. */
export const PROJECT_NOT_FOUND_ERROR =
  "Project not found, or you are not allowed to create agents in it. Call list_projects to see the projects you can use."

/**
 * What the platform MCP endpoint does on behalf of a person. The checks are
 * the ones the HTTP routes run (`project.read` to list, `agent.create` on the
 * project to create, plus `agent.duplicate` on the agent to copy it),
 * restricted to the projects and permissions of the grant, so an MCP client
 * never reaches more than the person allowed.
 */
@Injectable()
export class McpAgentToolsService {
  constructor(
    private readonly configService: ConfigService,
    private readonly permissionService: PermissionService,
    private readonly projectRepository: ProjectRepository,
    private readonly agentsService: AgentsService,
    private readonly agentDuplicationService: AgentDuplicationService,
    private readonly agentRepository: AgentRepository,
    private readonly agentSettingsService: AgentSettingsService,
    private readonly activitiesService: ActivitiesService,
  ) {}

  async listProjects(caller: McpCaller): Promise<McpProject[]> {
    if (!caller.permissions.includes(PROJECT_READ_PERMISSION)) return []
    const readableProjectIds = new Set(
      await this.permissionService.listResourceIds(caller.userId, PROJECT_READ_PERMISSION),
    )
    const projects = await this.projectRepository.findPickerProjectsByIds(
      caller.projectIds.filter((projectId) => readableProjectIds.has(projectId)),
    )
    return Promise.all(
      projects.map(async (project) => ({
        ...project,
        canCreateAgents: await this.canCreateAgents(caller, project.id),
      })),
    )
  }

  async createAgent(caller: McpCaller, input: McpCreateAgentInput): Promise<McpCreateAgentResult> {
    const { projectId, ...agentFields } = input
    const { userId } = caller

    if (!(await this.canCreateAgents(caller, projectId))) {
      return { ok: false, error: PROJECT_NOT_FOUND_ERROR }
    }
    const [project] = await this.projectRepository.findPickerProjectsByIds([projectId])
    if (!project) {
      return { ok: false, error: PROJECT_NOT_FOUND_ERROR }
    }

    // The tool's input schema checked the fields. The API gives every setting left out the default
    // of the creation type, as for the studio.
    const connectScope = { organizationId: project.organizationId, projectId }
    try {
      const { agent } = await this.agentsService.createAgent({
        connectScope,
        fields: agentFields,
        userId,
      })
      await this.activitiesService.createActivity({
        action: "agent.create",
        userId,
        organizationId: connectScope.organizationId,
        projectId,
        entityId: null,
        entityType: null,
      })
      return {
        ok: true,
        agent: {
          id: agent.id,
          name: agent.name,
          type: agent.type,
          projectId,
          organizationId: connectScope.organizationId,
          published: false,
          studioUrl: buildStudioAgentUrl(this.configService, {
            ...connectScope,
            agentId: agent.id,
          }),
        },
      }
    } catch (error) {
      // Business rules (name length, JSON schema of an extraction agent...)
      // come back as HTTP exceptions with a readable message.
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  /**
   * Agents of a granted project the person is a member of, with whether update_agent can change
   * them. An agent that was never published, such as a fresh copy, is only a draft, so it is
   * listed to the people who can read its settings, as in the studio.
   */
  async listAgents(caller: McpCaller, projectId: string): Promise<McpResult<McpAgent[]>> {
    const canReadProject =
      caller.permissions.includes(PROJECT_READ_PERMISSION) &&
      caller.projectIds.includes(projectId) &&
      (await this.permissionService.has(caller.userId, PROJECT_READ_PERMISSION, {
        type: "project",
        id: projectId,
      }))
    const [project] = canReadProject
      ? await this.projectRepository.findPickerProjectsByIds([projectId])
      : []
    if (!project) {
      return {
        ok: false,
        error: "Project not found. Call list_projects to see the projects you can use.",
      }
    }

    const connectScope = { organizationId: project.organizationId, projectId }
    const { agents } = await this.agentsService.listAgents({ userId: caller.userId, connectScope })
    const canCreateAgents = await this.canCreateAgents(caller, projectId)
    const value = await Promise.all(
      agents.map(async (agent): Promise<McpAgent[]> => {
        const publishedSettings = await this.agentSettingsService.findProduction({
          connectScope,
          agentId: agent.id,
        })
        if (!publishedSettings && !(await this.canReadSettings(caller.userId, agent.id))) return []
        const settings =
          publishedSettings ??
          (await this.agentSettingsService.getLatest({
            connectScope,
            agentId: agent.id,
          }))
        const target = { ...connectScope, agentId: agent.id }
        return [
          {
            id: agent.id,
            name: agent.name,
            type: agent.type,
            model: settings.model,
            published: publishedSettings !== undefined,
            canUpdate: await this.canUpdateAgent(caller, target),
            canDuplicate:
              canCreateAgents && (await this.holdsDuplicatePermission(caller, agent.id)),
            studioUrl: buildStudioAgentUrl(this.configService, target),
          },
        ]
      }),
    )
    return { ok: true, value: value.flat() }
  }

  /**
   * One agent of a granted project, with its published version, its draft and its versions, so
   * a client reads what it changes and picks what a run pins. Only for the people who can read
   * the agent's settings, as over HTTP: the versions hold the agent's instructions.
   */
  async getAgent(caller: McpCaller, agentId: string): Promise<McpResult<McpAgentDetails>> {
    const agent = await this.agentRepository.findSummaryWithScopeById(agentId)
    const canRead =
      agent !== null &&
      caller.permissions.includes(PROJECT_READ_PERMISSION) &&
      caller.projectIds.includes(agent.projectId) &&
      (await this.permissionService.has(caller.userId, AGENT_READ_PERMISSION, {
        type: "agent",
        id: agentId,
      })) &&
      (await this.canReadSettings(caller.userId, agentId))
    if (!agent || !canRead) return { ok: false, error: AGENT_NOT_READABLE_ERROR }

    const connectScope = { organizationId: agent.organizationId, projectId: agent.projectId }
    const revisions = await this.agentSettingsService.getAll({
      connectScope,
      agentId,
      includesDraft: true,
    })
    const published = revisions.find((settings) => settings.isProduction)
    const draft = revisions.find((settings) => settings.isDraft)
    const shown = published ?? draft
    if (!shown) return { ok: false, error: AGENT_NOT_READABLE_ERROR }

    const target = { ...connectScope, agentId }
    return {
      ok: true,
      value: {
        id: agentId,
        name: agent.name,
        type: agent.type,
        model: shown.model,
        published: published !== undefined,
        canUpdate: await this.canUpdateAgent(caller, target),
        canDuplicate: await this.canDuplicateAgent(caller, target),
        studioUrl: buildStudioAgentUrl(this.configService, target),
        publishedVersion: published ? toAgentVersion(published) : null,
        draft: draft ? toAgentVersion(draft) : null,
        revisions: revisions.map((settings) => ({
          revision: settings.revision,
          isDraft: settings.isDraft,
          isProduction: settings.isProduction,
          name: settings.revisionName ?? null,
          updatedAt: settings.updatedAt.toISOString(),
        })),
      },
    }
  }

  /**
   * Changes the draft settings of an agent, like editing in the studio. The
   * draft goes on top of an existing one, or starts from the published
   * version. Nothing is published: that stays a decision made in the studio.
   */
  async updateAgent(
    caller: McpCaller,
    input: { agentId: string } & McpAgentSettingsFields,
  ): Promise<McpResult<McpUpdatedAgent>> {
    const { agentId, ...requestedFields } = input
    const scope = await this.agentRepository.findScopeById(agentId)
    if (!scope || !(await this.canUpdateAgent(caller, { ...scope, agentId }))) {
      return { ok: false, error: AGENT_NOT_FOUND_ERROR }
    }

    const fields = Object.fromEntries(
      Object.entries(requestedFields).filter(([, value]) => value !== undefined),
    )
    if (Object.keys(fields).length === 0) {
      return { ok: false, error: "Nothing to change: give at least one setting." }
    }
    const parsed = partialUpdateAgentSettingsSchema.safeParse(fields)
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues
          .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
          .join("\n"),
      }
    }

    const connectScope = scope
    try {
      const fieldsToUpdate = await this.agentSettingsService.checkModelUpdate({
        connectScope,
        agentId,
        fieldsToUpdate: parsed.data,
      })
      const { agent, agentSettings } = await this.agentSettingsService.updateAllSettings({
        connectScope,
        agentId,
        fieldsToUpdate,
      })
      await this.activitiesService.createActivity({
        action: "agentSettings.update",
        userId: caller.userId,
        organizationId: connectScope.organizationId,
        projectId: connectScope.projectId,
        entityId: agentId,
        entityType: "agent",
      })
      const target = { ...connectScope, agentId }
      return {
        ok: true,
        value: {
          id: agent.id,
          name: agent.name,
          type: agent.type,
          model: agentSettings.model,
          published:
            (await this.agentSettingsService.findProduction({ connectScope, agentId })) !==
            undefined,
          draftRevision: agentSettings.revision,
          canUpdate: true,
          canDuplicate: await this.canDuplicateAgent(caller, target),
          studioUrl: buildStudioAgentUrl(this.configService, target),
        },
      }
    } catch (error) {
      // Business rules (an extraction agent without a JSON schema...) come
      // back as HTTP exceptions with a readable message.
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  /**
   * Saves the agent's draft as a version with a name and a description, like the studio's Save
   * action, so a run can evaluate it. It never puts the version in production, even the first
   * saved version of an agent: that stays a decision made in the studio.
   */
  async saveAgentVersion(
    caller: McpCaller,
    input: { agentId: string; name: string; description?: string },
  ): Promise<McpResult<McpSavedAgent>> {
    const { agentId } = input
    const agent = await this.agentRepository.findSummaryWithScopeById(agentId)
    if (
      !agent ||
      !(await this.canSaveAgentVersion(caller, { projectId: agent.projectId, agentId }))
    ) {
      return { ok: false, error: AGENT_NOT_FOUND_ERROR }
    }

    const connectScope = { organizationId: agent.organizationId, projectId: agent.projectId }
    const saved = await this.agentSettingsService.saveDraft({
      connectScope,
      agentId,
      revisionName: input.name,
      revisionDesc: input.description,
    })
    if (!saved) return { ok: false, error: NO_DRAFT_TO_SAVE_ERROR }

    await this.activitiesService.createActivity({
      action: "agentSettings.create",
      userId: caller.userId,
      organizationId: connectScope.organizationId,
      projectId: connectScope.projectId,
      entityId: agentId,
      entityType: "agent",
    })
    const target = { ...connectScope, agentId }
    return {
      ok: true,
      value: {
        id: agentId,
        name: agent.name,
        type: agent.type,
        model: saved.model,
        published:
          (await this.agentSettingsService.findProduction({ connectScope, agentId })) !== undefined,
        savedRevision: saved.revision,
        savedRevisionIsProduction: false,
        canUpdate: true,
        canDuplicate: await this.canDuplicateAgent(caller, target),
        studioUrl: buildStudioAgentUrl(target),
      },
    }
  }

  /**
   * Copies an agent into a new agent of its project, like the studio's Duplicate action: the
   * copy takes the published settings, tools, sub-agents and sources under a new name, and its
   * settings are a draft. Nothing is published: that stays a decision made in the studio.
   */
  async duplicateAgent(
    caller: McpCaller,
    input: { agentId: string; name: string },
  ): Promise<McpResult<McpUpdatedAgent>> {
    const { agentId } = input
    const scope = await this.agentRepository.findScopeById(agentId)
    if (!scope || !(await this.canDuplicateAgent(caller, { ...scope, agentId }))) {
      return { ok: false, error: AGENT_NOT_DUPLICABLE_ERROR }
    }

    const connectScope = scope
    try {
      const { agent, agentSettings } = await this.agentDuplicationService.duplicateAgent({
        connectScope,
        agentId,
        name: input.name,
        userId: caller.userId,
      })
      await this.activitiesService.createActivity({
        action: "agent.duplicate",
        userId: caller.userId,
        organizationId: connectScope.organizationId,
        projectId: connectScope.projectId,
        entityId: agentId,
        entityType: "agent",
      })
      const target = { ...connectScope, agentId: agent.id }
      return {
        ok: true,
        value: {
          id: agent.id,
          name: agent.name,
          type: agent.type,
          model: agentSettings.model,
          published: false,
          draftRevision: agentSettings.revision,
          canUpdate: await this.canUpdateAgent(caller, target),
          canDuplicate: await this.canDuplicateAgent(caller, target),
          studioUrl: buildStudioAgentUrl(this.configService, target),
        },
      }
    } catch (error) {
      // The tool's input schema already refuses a short name before this runs: what the
      // duplication service refuses comes back as an HTTP exception with a readable message.
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  /**
   * Granted `agent.create` on the project, and allowed now to copy the agent (owner or admin of
   * it) and to create agents in its project, since the copy is a new agent there.
   */
  private async canDuplicateAgent(
    caller: McpCaller,
    target: { projectId: string; agentId: string },
  ): Promise<boolean> {
    if (!(await this.canCreateAgents(caller, target.projectId))) return false
    return this.holdsDuplicatePermission(caller, target.agentId)
  }

  /** Whether the person can read the agent's settings, as over HTTP. */
  canReadSettings(userId: string, agentId: string): Promise<boolean> {
    return canReadAgentSettings(this.permissionService, userId, agentId)
  }

  private holdsDuplicatePermission(caller: McpCaller, agentId: string): Promise<boolean> {
    return this.permissionService.has(caller.userId, AGENT_DUPLICATE_PERMISSION, {
      type: "agent",
      id: agentId,
    })
  }

  /** Granted on the project, and allowed to edit the agent's draft now. */
  private async canUpdateAgent(
    caller: McpCaller,
    target: { projectId: string; agentId: string },
  ): Promise<boolean> {
    if (!caller.projectIds.includes(target.projectId)) return false
    if (!caller.permissions.includes(MCP_AGENT_SETTINGS_PERMISSION)) return false
    return this.permissionService.has(caller.userId, AGENT_SETTINGS_DRAFT_UPDATE_PERMISSION, {
      type: "agent",
      id: target.agentId,
    })
  }

  /** Allowed to edit the draft through the grant, and to save it as a version, as in the studio. */
  private async canSaveAgentVersion(
    caller: McpCaller,
    target: { projectId: string; agentId: string },
  ): Promise<boolean> {
    if (!(await this.canUpdateAgent(caller, target))) return false
    return this.permissionService.has(caller.userId, AGENT_SETTINGS_DRAFT_PUBLISH_PERMISSION, {
      type: "agent",
      id: target.agentId,
    })
  }

  private async canCreateAgents(caller: McpCaller, projectId: string): Promise<boolean> {
    if (!caller.projectIds.includes(projectId)) return false
    if (!caller.permissions.includes(AGENT_CREATE_PERMISSION)) return false
    return this.permissionService.has(caller.userId, AGENT_CREATE_PERMISSION, {
      type: "project",
      id: projectId,
    })
  }
}

function toAgentVersion(settings: AgentSettingsRecord): McpAgentVersion {
  return {
    revision: settings.revision,
    model: settings.model,
    instructions: settings.instructions,
    greetingMessage: settings.greetingMessage ?? null,
  }
}

function buildStudioAgentUrl(
  configService: ConfigService,
  {
    organizationId,
    projectId,
    agentId,
  }: {
    organizationId: string
    projectId: string
    agentId: string
  },
): string | null {
  const appPublicUrl = getAppPublicUrl(configService)
  if (!appPublicUrl) return null
  return `${appPublicUrl}/studio/o/${organizationId}/p/${projectId}/a/${agentId}`
}
