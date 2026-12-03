import {
  createResourceLibrarySchema,
  createResourceSchema,
  type ResourceDto,
  updateResourceLibrarySchema,
  updateResourceSchema,
} from "@bayes-platform/api-contracts"
import { Injectable } from "@nestjs/common"
import type { z } from "zod"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AppConfig } from "@/config/app-config"
import { getAppPublicUrl } from "@/config/app-public-url"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ActivitiesService } from "@/domains/activities/activities.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ProjectRepository } from "@/domains/projects/project.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { PermissionService } from "@/domains/rbac/permission.service"
import {
  RESOURCE_LIBRARY_CREATE_PERMISSION,
  RESOURCE_LIBRARY_DELETE_PERMISSION,
  RESOURCE_LIBRARY_READ_PERMISSION,
  RESOURCE_LIBRARY_UPDATE_PERMISSION,
} from "@/domains/rbac/rbac.constants"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { toResourceDto } from "@/domains/resource-libraries/resource-libraries.helpers"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ResourceLibrariesService } from "@/domains/resource-libraries/resource-libraries.service"
import type { McpCaller, McpResult } from "./mcp-agent-tools.service"

/** What the tools read from a library the service returns (the entity stays in its domain). */
type ResourceLibrary = {
  id: string
  title: string
  organizationId: string
  projectId: string
  resources: Parameters<typeof toResourceDto>[0][]
}

/** A resource as MCP clients see it: a file resource names its file, not where it is stored. */
export type McpResource = {
  id: string
  title: string
  description: string
  matchingHints: string | null
  linkType: ResourceDto["linkType"]
  url: string | null
  fileName: string | null
}

export type McpResourceLibrary = {
  id: string
  title: string
  resources: McpResource[]
  canUpdate: boolean
  canDelete: boolean
  studioUrl: string | null
}

export type McpResourceLibraries = {
  resourceLibraries: McpResourceLibrary[]
  canCreate: boolean
}

export type McpLibraryTarget = { projectId: string; resourceLibraryId: string }

export type McpAddResourceInput = McpLibraryTarget & {
  title: string
  description?: string
  matchingHints?: string
  url: string
}

export type McpUpdateResourceInput = McpLibraryTarget & {
  resourceId: string
  title?: string
  description?: string
  matchingHints?: string | null
  url?: string
}

/** Same answer for a missing project, one outside the grant and one the caller cannot read. */
export const RESOURCE_LIBRARY_PROJECT_NOT_FOUND_ERROR =
  "Project not found, or you are not allowed to see its resource libraries. Call list_projects to see the projects you can use."

/** Same answer for a missing library, one outside the grant and one the caller cannot change. */
export const RESOURCE_LIBRARY_NOT_FOUND_ERROR =
  "Resource library not found, or you are not allowed to change it. Call list_resource_libraries to see the libraries you can use."

export const RESOURCE_NOT_FOUND_ERROR =
  "Resource not found in this library. Call list_resource_libraries to see its resources."

type ResourceLibraryPermission =
  | typeof RESOURCE_LIBRARY_READ_PERMISSION
  | typeof RESOURCE_LIBRARY_CREATE_PERMISSION
  | typeof RESOURCE_LIBRARY_UPDATE_PERMISSION
  | typeof RESOURCE_LIBRARY_DELETE_PERMISSION

/**
 * What the platform MCP endpoint does on a project's resource libraries on behalf of a person.
 * The checks are the ones the HTTP routes run (`resource_library.*` on the project), restricted
 * to the projects and permissions of the grant. MCP clients only add links: a file resource is
 * uploaded in the studio, and its title, description and hints can then be changed here.
 */
@Injectable()
export class McpResourceLibraryToolsService {
  constructor(
    private readonly appConfig: AppConfig,
    private readonly permissionService: PermissionService,
    private readonly projectRepository: ProjectRepository,
    private readonly resourceLibrariesService: ResourceLibrariesService,
    private readonly activitiesService: ActivitiesService,
  ) {}

  async listResourceLibraries(
    caller: McpCaller,
    projectId: string,
  ): Promise<McpResult<McpResourceLibraries>> {
    const connectScope = await this.resolveScope(
      caller,
      projectId,
      RESOURCE_LIBRARY_READ_PERMISSION,
    )
    if (!connectScope) return { ok: false, error: RESOURCE_LIBRARY_PROJECT_NOT_FOUND_ERROR }

    const [canCreate, canUpdate, canDelete] = await Promise.all([
      this.canUse(caller, projectId, RESOURCE_LIBRARY_CREATE_PERMISSION),
      this.canUse(caller, projectId, RESOURCE_LIBRARY_UPDATE_PERMISSION),
      this.canUse(caller, projectId, RESOURCE_LIBRARY_DELETE_PERMISSION),
    ])
    const libraries = await this.resourceLibrariesService.listResourceLibraries(connectScope)
    return {
      ok: true,
      value: {
        resourceLibraries: libraries.map((library) =>
          toMcpResourceLibrary(this.appConfig, library, { canUpdate, canDelete }),
        ),
        canCreate,
      },
    }
  }

  async createResourceLibrary(
    caller: McpCaller,
    input: { projectId: string; title: string },
  ): Promise<McpResult<McpResourceLibrary>> {
    const connectScope = await this.resolveScope(
      caller,
      input.projectId,
      RESOURCE_LIBRARY_CREATE_PERMISSION,
    )
    if (!connectScope) {
      return {
        ok: false,
        error:
          "Project not found, or you are not allowed to create resource libraries in it. Call list_projects to see the projects you can use.",
      }
    }
    const parsed = createResourceLibrarySchema.safeParse({ title: input.title })
    if (!parsed.success) return { ok: false, error: formatIssues(parsed.error) }

    const library = await this.resourceLibrariesService.createResourceLibrary({
      connectScope,
      fields: parsed.data,
    })
    await this.trackActivity(caller, connectScope, "resourceLibrary.create", null)
    return { ok: true, value: await this.toMcpResourceLibraryFor(caller, library) }
  }

  async updateResourceLibrary(
    caller: McpCaller,
    input: McpLibraryTarget & { title: string },
  ): Promise<McpResult<McpResourceLibrary>> {
    const parsed = updateResourceLibrarySchema.safeParse({ title: input.title })
    if (!parsed.success) return { ok: false, error: formatIssues(parsed.error) }

    return this.changeLibrary(caller, input, "resourceLibrary.update", async (connectScope) => ({
      ok: true,
      value: await this.resourceLibrariesService.updateResourceLibrary({
        connectScope,
        resourceLibraryId: input.resourceLibraryId,
        fieldsToUpdate: parsed.data,
      }),
    }))
  }

  async deleteResourceLibrary(
    caller: McpCaller,
    input: McpLibraryTarget,
  ): Promise<McpResult<{ id: string }>> {
    const found = await this.findLibrary(caller, input, RESOURCE_LIBRARY_DELETE_PERMISSION)
    if (!found) return { ok: false, error: RESOURCE_LIBRARY_NOT_FOUND_ERROR }

    const { connectScope } = found
    await this.resourceLibrariesService.deleteResourceLibrary({
      connectScope,
      resourceLibraryId: input.resourceLibraryId,
    })
    await this.trackActivity(
      caller,
      connectScope,
      "resourceLibrary.delete",
      input.resourceLibraryId,
    )
    return { ok: true, value: { id: input.resourceLibraryId } }
  }

  async addResource(
    caller: McpCaller,
    input: McpAddResourceInput,
  ): Promise<McpResult<McpResourceLibrary>> {
    const { title, description, matchingHints, url } = input
    const parsed = createResourceSchema.safeParse({
      title,
      description: description ?? "",
      ...withoutUndefined({ matchingHints }),
      linkType: "url",
      url,
    })
    if (!parsed.success) return { ok: false, error: formatIssues(parsed.error) }

    return this.changeLibrary(
      caller,
      input,
      "resourceLibrary.addResource",
      async (connectScope) => ({
        ok: true,
        value: await this.resourceLibrariesService.addResource({
          connectScope,
          resourceLibraryId: input.resourceLibraryId,
          fields: parsed.data,
        }),
      }),
    )
  }

  /**
   * Changes only the given fields of a resource. A new url turns a file resource into a link:
   * the resource no longer points to its file, which is then removed from storage.
   */
  async updateResource(
    caller: McpCaller,
    input: McpUpdateResourceInput,
  ): Promise<McpResult<McpResourceLibrary>> {
    const { resourceId, title, description, matchingHints, url } = input
    if ([title, description, matchingHints, url].every((value) => value === undefined)) {
      return { ok: false, error: "Nothing to change: give at least one field." }
    }

    return this.changeLibrary(
      caller,
      input,
      "resourceLibrary.updateResource",
      async (connectScope, library) => {
        const currentRow = library.resources.find((resource) => resource.id === resourceId)
        if (!currentRow) return { ok: false, error: RESOURCE_NOT_FOUND_ERROR }
        const current = toResourceDto(currentRow)

        const { id: _id, ...currentFields } = current
        const parsed = updateResourceSchema.safeParse({
          ...currentFields,
          ...withoutUndefined({ title, description }),
          ...(matchingHints === null
            ? { matchingHints: undefined }
            : withoutUndefined({ matchingHints })),
          ...(url === undefined ? {} : { linkType: "url", url, file: undefined }),
        })
        if (!parsed.success) return { ok: false, error: formatIssues(parsed.error) }

        return {
          ok: true,
          value: await this.resourceLibrariesService.updateResource({
            connectScope,
            resourceLibraryId: library.id,
            resourceId,
            fields: parsed.data,
          }),
        }
      },
    )
  }

  async deleteResource(
    caller: McpCaller,
    input: McpLibraryTarget & { resourceId: string },
  ): Promise<McpResult<McpResourceLibrary>> {
    return this.changeLibrary(
      caller,
      input,
      "resourceLibrary.deleteResource",
      async (connectScope, library) => {
        if (!library.resources.some((resource) => resource.id === input.resourceId)) {
          return { ok: false, error: RESOURCE_NOT_FOUND_ERROR }
        }
        return {
          ok: true,
          value: await this.resourceLibrariesService.deleteResource({
            connectScope,
            resourceLibraryId: library.id,
            resourceId: input.resourceId,
          }),
        }
      },
    )
  }

  /** Runs a change that needs `resource_library.update`, then records it like the HTTP route. */
  private async changeLibrary(
    caller: McpCaller,
    target: McpLibraryTarget,
    action: string,
    change: (
      connectScope: RequiredConnectScope,
      library: ResourceLibrary,
    ) => Promise<McpResult<ResourceLibrary>>,
  ): Promise<McpResult<McpResourceLibrary>> {
    const found = await this.findLibrary(caller, target, RESOURCE_LIBRARY_UPDATE_PERMISSION)
    if (!found) return { ok: false, error: RESOURCE_LIBRARY_NOT_FOUND_ERROR }

    const result = await change(found.connectScope, found.library)
    if (!result.ok) return result
    await this.trackActivity(caller, found.connectScope, action, target.resourceLibraryId)
    return { ok: true, value: await this.toMcpResourceLibraryFor(caller, result.value) }
  }

  /** The project's scope, when it is granted and the person holds the permission on it now. */
  private async resolveScope(
    caller: McpCaller,
    projectId: string,
    permission: ResourceLibraryPermission,
  ): Promise<RequiredConnectScope | null> {
    if (!(await this.canUse(caller, projectId, permission))) return null
    const [project] = await this.projectRepository.findPickerProjectsByIds([projectId])
    return project ? { organizationId: project.organizationId, projectId } : null
  }

  /** The library, when it belongs to a project `resolveScope` lets the caller act on. */
  private async findLibrary(
    caller: McpCaller,
    target: McpLibraryTarget,
    permission: ResourceLibraryPermission,
  ): Promise<{ connectScope: RequiredConnectScope; library: ResourceLibrary } | null> {
    const connectScope = await this.resolveScope(caller, target.projectId, permission)
    if (!connectScope) return null
    const library = await this.resourceLibrariesService.findResourceLibraryById({
      connectScope,
      resourceLibraryId: target.resourceLibraryId,
    })
    return library ? { connectScope, library } : null
  }

  private async canUse(
    caller: McpCaller,
    projectId: string,
    permission: ResourceLibraryPermission,
  ): Promise<boolean> {
    if (!caller.projectIds.includes(projectId)) return false
    if (!caller.permissions.includes(permission)) return false
    return this.permissionService.has(caller.userId, permission, { type: "project", id: projectId })
  }

  private async toMcpResourceLibraryFor(
    caller: McpCaller,
    library: ResourceLibrary,
  ): Promise<McpResourceLibrary> {
    const [canUpdate, canDelete] = await Promise.all([
      this.canUse(caller, library.projectId, RESOURCE_LIBRARY_UPDATE_PERMISSION),
      this.canUse(caller, library.projectId, RESOURCE_LIBRARY_DELETE_PERMISSION),
    ])
    return toMcpResourceLibrary(this.appConfig, library, { canUpdate, canDelete })
  }

  private async trackActivity(
    caller: McpCaller,
    connectScope: RequiredConnectScope,
    action: string,
    resourceLibraryId: string | null,
  ): Promise<void> {
    await this.activitiesService.createActivity({
      action,
      userId: caller.userId,
      organizationId: connectScope.organizationId,
      projectId: connectScope.projectId,
      entityId: resourceLibraryId,
      entityType: resourceLibraryId ? "resourceLibrary" : null,
    })
  }
}

function toMcpResourceLibrary(
  appConfig: AppConfig,
  library: ResourceLibrary,
  rights: { canUpdate: boolean; canDelete: boolean },
): McpResourceLibrary {
  return {
    id: library.id,
    title: library.title,
    resources: (library.resources ?? []).map((resource) => toMcpResource(toResourceDto(resource))),
    ...rights,
    studioUrl: buildStudioResourceLibraryUrl(appConfig, library),
  }
}

function toMcpResource(resource: ResourceDto): McpResource {
  return {
    id: resource.id,
    title: resource.title,
    description: resource.description,
    matchingHints: resource.matchingHints ?? null,
    linkType: resource.linkType,
    url: resource.url ?? null,
    fileName: resource.file?.fileName ?? null,
  }
}

function withoutUndefined<T extends Record<string, unknown>>(fields: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as Partial<T>
}

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
    .join("\n")
}

function buildStudioResourceLibraryUrl(
  appConfig: AppConfig,
  { organizationId, projectId, id }: Pick<ResourceLibrary, "organizationId" | "projectId" | "id">,
): string | null {
  const appPublicUrl = getAppPublicUrl(appConfig)
  if (!appPublicUrl) return null
  return `${appPublicUrl}/studio/o/${organizationId}/p/${projectId}/resource-libraries/${id}`
}
