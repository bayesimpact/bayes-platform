import type {
  CreateResourceDto,
  PresignResourceFileRequestDto,
  PresignResourceFileResponseDto,
  UpdateResourceDto,
} from "@bayes-platform/api-contracts"
import { Injectable, NotFoundException } from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import { In, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ResourceLibraryFilesService } from "@/domains/documents/resource-library-files/resource-library-files.service"
import { ResourceLibrary } from "./resource-library.entity"
import { byPosition } from "./resource-library-link.helper"
import type { ResourceLibraryResource } from "./resource-library-resource.entity"
import type {
  PublicResourceFile,
  ResourceLibraryResourceFields,
} from "./resource-library-resource.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ResourceLibraryResourceRepository } from "./resource-library-resource.repository"

@Injectable()
export class ResourceLibrariesService {
  constructor(
    @InjectRepository(ResourceLibrary)
    private readonly resourceLibraryRepository: Repository<ResourceLibrary>,
    private readonly resourceRepository: ResourceLibraryResourceRepository,
    private readonly resourceLibraryFilesService: ResourceLibraryFilesService,
  ) {
    this.resourceLibraryConnectRepository = new ConnectRepository(
      resourceLibraryRepository,
      "resource-libraries",
    )
  }

  private readonly resourceLibraryConnectRepository: ConnectRepository<ResourceLibrary>

  async createResourceLibrary({
    connectScope,
    fields,
  }: {
    connectScope: RequiredConnectScope
    fields: { title: string }
  }): Promise<ResourceLibrary> {
    const created = await this.resourceLibraryConnectRepository.createAndSave(connectScope, {
      title: fields.title,
    })
    created.resources = []
    return created
  }

  async listResourceLibraries(connectScope: RequiredConnectScope): Promise<ResourceLibrary[]> {
    // `find`, not a query builder: it is what loads each library's resources.
    const libraries = await this.resourceLibraryConnectRepository.find(connectScope, {})
    return libraries
      .map(withSortedResources)
      .sort((first, second) => first.title.localeCompare(second.title))
  }

  async findResourceLibraryById({
    connectScope,
    resourceLibraryId,
  }: {
    connectScope: RequiredConnectScope
    resourceLibraryId: string
  }): Promise<ResourceLibrary | null> {
    const [library] = await this.resourceLibraryConnectRepository.find(connectScope, {
      where: { id: resourceLibraryId },
    })
    return library ? withSortedResources(library) : null
  }

  async findResourceLibrariesByIds({
    connectScope,
    ids,
  }: {
    connectScope: RequiredConnectScope
    ids: string[]
  }): Promise<ResourceLibrary[]> {
    if (ids.length === 0) return []
    const libraries = await this.resourceLibraryRepository.findBy({
      id: In(ids),
      organizationId: connectScope.organizationId,
      projectId: connectScope.projectId,
    })
    return libraries.map(withSortedResources)
  }

  async updateResourceLibrary({
    connectScope,
    resourceLibraryId,
    fieldsToUpdate,
  }: {
    connectScope: RequiredConnectScope
    resourceLibraryId: string
    fieldsToUpdate: { title: string }
  }): Promise<ResourceLibrary> {
    const updated = await this.resourceLibraryConnectRepository.updateManyBy({
      connectScope,
      where: { id: resourceLibraryId },
      fields: { title: fieldsToUpdate.title },
    })
    if (updated === 0) {
      throw new NotFoundException(`ResourceLibrary with id ${resourceLibraryId} not found`)
    }
    return this.getResourceLibraryOrThrow(connectScope, resourceLibraryId)
  }

  /**
   * Reserves a file for a browser upload. The server picks where it is stored and returns only
   * the id to give back in `addResource` or `updateResource`, with the URL that takes the bytes.
   */
  presignResourceFile(params: {
    connectScope: RequiredConnectScope
    file: PresignResourceFileRequestDto
    userId: string
  }): Promise<PresignResourceFileResponseDto> {
    return this.resourceLibraryFilesService.presign(params)
  }

  async addResource({
    connectScope,
    resourceLibraryId,
    fields,
  }: {
    connectScope: RequiredConnectScope
    resourceLibraryId: string
    fields: CreateResourceDto
  }): Promise<ResourceLibrary> {
    await this.getResourceLibraryOrThrow(connectScope, resourceLibraryId)
    const resourceFields = await this.toResourceFields(connectScope, fields)
    await this.resourceRepository.appendToLibrary(connectScope, resourceLibraryId, resourceFields)
    return this.getResourceLibraryOrThrow(connectScope, resourceLibraryId)
  }

  async updateResource({
    connectScope,
    resourceLibraryId,
    resourceId,
    fields,
  }: {
    connectScope: RequiredConnectScope
    resourceLibraryId: string
    resourceId: string
    fields: UpdateResourceDto
  }): Promise<ResourceLibrary> {
    const current = await this.getResourceOrThrow(connectScope, resourceLibraryId, resourceId)
    const resourceFields = await this.toResourceFields(connectScope, fields)
    await this.resourceRepository.updateFields(connectScope, resourceId, resourceFields)

    if (current.documentId && current.documentId !== resourceFields.documentId) {
      await this.deleteFileIfUnused(connectScope, current.documentId)
    }
    return this.getResourceLibraryOrThrow(connectScope, resourceLibraryId)
  }

  async deleteResource({
    connectScope,
    resourceLibraryId,
    resourceId,
  }: {
    connectScope: RequiredConnectScope
    resourceLibraryId: string
    resourceId: string
  }): Promise<ResourceLibrary> {
    const current = await this.getResourceOrThrow(connectScope, resourceLibraryId, resourceId)
    await this.resourceRepository.deleteOne(connectScope, resourceId)
    if (current.documentId) await this.deleteFileIfUnused(connectScope, current.documentId)
    return this.getResourceLibraryOrThrow(connectScope, resourceLibraryId)
  }

  async deleteResourceLibrary({
    connectScope,
    resourceLibraryId,
  }: {
    connectScope: RequiredConnectScope
    resourceLibraryId: string
  }): Promise<void> {
    const resourceLibrary = await this.getResourceLibraryOrThrow(connectScope, resourceLibraryId)
    const documentIds = [
      ...new Set(
        resourceLibrary.resources.flatMap((resource) =>
          resource.documentId ? [resource.documentId] : [],
        ),
      ),
    ]

    await this.resourceRepository.deleteByLibrary(connectScope, resourceLibrary.id)
    // Manually delete join-table rows before deleting the library to avoid foreign key errors.
    await this.resourceLibraryRepository.manager.query(
      "DELETE FROM agent_resource_library WHERE resource_library_id = $1",
      [resourceLibrary.id],
    )
    await this.resourceLibraryConnectRepository.deleteOneById({
      connectScope,
      id: resourceLibrary.id,
    })

    for (const documentId of documentIds) {
      await this.deleteFileIfUnused(connectScope, documentId)
    }
  }

  /** The stored file behind the public, unauthenticated file link, or null when there is none. */
  findPublicResourceFile(target: {
    organizationId: string
    projectId: string
    resourceLibraryId: string
    resourceId: string
  }): Promise<PublicResourceFile | null> {
    return this.resourceRepository.findPublicFile(target)
  }

  /**
   * Turns what a client sent into what a resource row holds. A file is named by the id of an
   * upload the server issued for this project: the client never gives a storage path.
   */
  private async toResourceFields(
    connectScope: RequiredConnectScope,
    fields: CreateResourceDto | UpdateResourceDto,
  ): Promise<ResourceLibraryResourceFields> {
    const common = {
      title: fields.title,
      description: fields.description,
      matchingHints: fields.matchingHints ?? null,
    }
    if (fields.linkType === "url" || !fields.file) {
      return { ...common, linkType: "url", url: fields.url ?? null, documentId: null }
    }
    const fileId = await this.resourceLibraryFilesService.confirm(connectScope, fields.file.fileId)
    return { ...common, linkType: "file", url: null, documentId: fileId }
  }

  /** Removes a resource file from the database and from storage once no resource points at it. */
  private async deleteFileIfUnused(
    connectScope: RequiredConnectScope,
    documentId: string,
  ): Promise<void> {
    if ((await this.resourceRepository.countByDocument(connectScope, documentId)) > 0) return
    await this.resourceLibraryFilesService.delete(connectScope, documentId)
  }

  private async getResourceOrThrow(
    connectScope: RequiredConnectScope,
    resourceLibraryId: string,
    resourceId: string,
  ): Promise<ResourceLibraryResource> {
    const resource = await this.resourceRepository.findOneInLibrary(
      connectScope,
      resourceLibraryId,
      resourceId,
    )
    if (!resource) throw new NotFoundException(`Resource with id ${resourceId} not found`)
    return resource
  }

  private async getResourceLibraryOrThrow(
    connectScope: RequiredConnectScope,
    resourceLibraryId: string,
  ): Promise<ResourceLibrary> {
    const resourceLibrary = await this.findResourceLibraryById({ connectScope, resourceLibraryId })
    if (!resourceLibrary) {
      throw new NotFoundException(`ResourceLibrary with id ${resourceLibraryId} not found`)
    }
    return resourceLibrary
  }
}

function withSortedResources(library: ResourceLibrary): ResourceLibrary {
  library.resources = [...(library.resources ?? [])].sort(byPosition)
  return library
}
