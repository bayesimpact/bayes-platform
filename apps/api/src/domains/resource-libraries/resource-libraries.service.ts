import type {
  CreateResourceDto,
  PresignResourceFileRequestDto,
  PresignResourceFileResponseDto,
  UpdateResourceDto,
} from "@bayes-platform/api-contracts"
import { Injectable, NotFoundException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ResourceLibraryFilesService } from "@/domains/documents/resource-library-files/resource-library-files.service"
import type { ResourceLibrary } from "./resource-library.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ResourceLibraryRepository } from "./resource-library.repository"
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
    private readonly resourceLibraryRepository: ResourceLibraryRepository,
    private readonly resourceRepository: ResourceLibraryResourceRepository,
    private readonly resourceLibraryFilesService: ResourceLibraryFilesService,
    private readonly transactionService: TransactionService,
  ) {}

  async createResourceLibrary({
    connectScope,
    fields,
  }: {
    connectScope: RequiredConnectScope
    fields: { title: string }
  }): Promise<ResourceLibrary> {
    const created = await this.resourceLibraryRepository.createLibrary(connectScope, fields.title)
    created.resources = []
    return created
  }

  async listResourceLibraries(connectScope: RequiredConnectScope): Promise<ResourceLibrary[]> {
    const libraries = await this.resourceLibraryRepository.listByProject(connectScope)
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
    const library = await this.resourceLibraryRepository.findOneById(
      connectScope,
      resourceLibraryId,
    )
    return library ? withSortedResources(library) : null
  }

  async findResourceLibrariesByIds({
    connectScope,
    ids,
  }: {
    connectScope: RequiredConnectScope
    ids: string[]
  }): Promise<ResourceLibrary[]> {
    const libraries = await this.resourceLibraryRepository.findByIds(connectScope, ids)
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
    const isUpdated = await this.resourceLibraryRepository.updateTitle(
      connectScope,
      resourceLibraryId,
      fieldsToUpdate.title,
    )
    if (!isUpdated) {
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
    const replacedFileId =
      current.documentId && current.documentId !== resourceFields.documentId
        ? current.documentId
        : null

    const freedPaths = await this.transactionService.run(async () => {
      await this.resourceRepository.updateFields(connectScope, resourceId, resourceFields)
      return this.removeUnusedFiles(connectScope, replacedFileId ? [replacedFileId] : [])
    })
    await this.resourceLibraryFilesService.deleteStoredFiles(freedPaths)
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
    const freedPaths = await this.transactionService.run(async () => {
      await this.resourceRepository.deleteOne(connectScope, resourceId)
      return this.removeUnusedFiles(connectScope, current.documentId ? [current.documentId] : [])
    })
    await this.resourceLibraryFilesService.deleteStoredFiles(freedPaths)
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

    // One transaction: the library, its resources and the rows of its files go together or not
    // at all. Storage is freed after the commit, since a stored file cannot be rolled back.
    const freedPaths = await this.transactionService.run(async () => {
      await this.resourceRepository.deleteByLibrary(connectScope, resourceLibrary.id)
      await this.resourceLibraryRepository.deleteOne(connectScope, resourceLibrary.id)
      return this.removeUnusedFiles(connectScope, documentIds)
    })
    await this.resourceLibraryFilesService.deleteStoredFiles(freedPaths)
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

  /**
   * Removes the rows of the files no resource points at any more, and returns where their bytes
   * are stored, for the caller to free once its transaction has committed.
   */
  private async removeUnusedFiles(
    connectScope: RequiredConnectScope,
    documentIds: string[],
  ): Promise<string[]> {
    const freedPaths: string[] = []
    for (const documentId of documentIds) {
      if ((await this.resourceRepository.countByDocument(connectScope, documentId)) > 0) continue
      const path = await this.resourceLibraryFilesService.deleteRow(connectScope, documentId)
      if (path) freedPaths.push(path)
    }
    return freedPaths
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
