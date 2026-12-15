import { randomUUID } from "node:crypto"
import { Factory } from "fishery"
import type { Repository } from "typeorm"
import type { RequiredScopeTransientParams } from "@/common/entities/connect-required-fields"
import type { Document } from "@/domains/documents/document.entity"
import { documentFactory } from "@/domains/documents/document.factory"
import type { Organization } from "@/domains/organizations/organization.entity"
import type { Project } from "@/domains/projects/project.entity"
import type { ResourceLibrary } from "./resource-library.entity"
import { ResourceLibraryResource } from "./resource-library-resource.entity"

type ResourceLibraryTransientParams = RequiredScopeTransientParams

class ResourceLibraryFactory extends Factory<ResourceLibrary, ResourceLibraryTransientParams> {}

type LibraryRepositories = { resourceLibraryRepository: Repository<ResourceLibrary> }

/**
 * A resource not yet tied to a library: the library factory gives it its scope, library and
 * position. A `file` resource takes the `document` built by `createResourceFileForProject`.
 */
export function buildResource(
  overrides: Partial<ResourceLibraryResource> = {},
): ResourceLibraryResource {
  const now = new Date()
  const linkType = overrides.linkType ?? "url"
  return {
    id: overrides.id ?? randomUUID(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    organizationId: overrides.organizationId ?? "",
    projectId: overrides.projectId ?? "",
    resourceLibraryId: overrides.resourceLibraryId ?? "",
    position: overrides.position ?? 0,
    title: overrides.title ?? "Getting Started Guide",
    description: overrides.description ?? "A short introduction to the basics.",
    matchingHints: overrides.matchingHints ?? null,
    linkType,
    url: linkType === "file" ? null : (overrides.url ?? "https://example.com/guide"),
    documentId:
      linkType === "file" ? (overrides.document?.id ?? overrides.documentId ?? null) : null,
    document: linkType === "file" ? (overrides.document ?? null) : null,
  } as ResourceLibraryResource
}

export const resourceLibraryFactory = ResourceLibraryFactory.define(
  ({ sequence, params, transientParams, afterBuild }) => {
    if (!transientParams.organization) {
      throw new Error("organization transient is required")
    }
    if (!transientParams.project) {
      throw new Error("project transient is required")
    }

    const now = new Date()
    const id = params.id || randomUUID()
    const organizationId = transientParams.organization.id
    const projectId = transientParams.project.id
    // After the build: fishery puts the given `resources` back as they were given.
    afterBuild((library) => {
      library.resources = library.resources.map((resource, position) => ({
        ...resource,
        organizationId,
        projectId,
        resourceLibraryId: id,
        position,
      })) as ResourceLibraryResource[]
    })
    return {
      id,
      createdAt: params.createdAt || now,
      updatedAt: params.updatedAt || now,
      deletedAt: params.deletedAt ?? null,
      organizationId,
      projectId,

      title: params.title || `Resource Library ${sequence}`,
      resources: (params.resources as ResourceLibraryResource[] | undefined) ?? [buildResource()],
      agents: params.agents || [],
    } satisfies ResourceLibrary
  },
)

/** Saves a built library, then its resources: the library row does not hold them. */
export async function saveResourceLibrary(
  repositories: LibraryRepositories,
  resourceLibrary: ResourceLibrary,
): Promise<ResourceLibrary> {
  const { resources, ...libraryRow } = resourceLibrary
  await repositories.resourceLibraryRepository.save(libraryRow)
  await repositories.resourceLibraryRepository.manager
    .getRepository(ResourceLibraryResource)
    .save(resources.map(({ document: _document, ...resourceRow }) => resourceRow))
  return resourceLibrary
}

export async function createResourceLibraryForProject({
  repositories,
  organization,
  project,
  params = {},
}: {
  repositories: LibraryRepositories
  organization: Organization
  project: Project
  params?: { resourceLibrary?: Partial<ResourceLibrary> }
}): Promise<ResourceLibrary> {
  const resourceLibrary = resourceLibraryFactory
    .transient({ organization, project })
    .build(params.resourceLibrary)
  return saveResourceLibrary(repositories, resourceLibrary)
}

/** An uploaded file a resource can point at, stored where the server would store it. */
export async function createResourceFileForProject({
  repositories,
  organization,
  project,
  document = {},
}: {
  repositories: { documentRepository: Repository<Document> }
  organization: Organization
  project: Project
  document?: Partial<Document>
}): Promise<Document> {
  const id = document.id ?? randomUUID()
  const built = documentFactory.transient({ organization, project }).build({
    id,
    sourceType: "resourceLibrary",
    fileName: "guide.pdf",
    storageRelativePath: `${organization.id}/${project.id}/${id}.pdf`,
    ...document,
  })
  await repositories.documentRepository.save(built)
  return built
}
