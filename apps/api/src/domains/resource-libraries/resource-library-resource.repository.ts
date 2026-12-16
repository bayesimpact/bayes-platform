import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { ResourceLibraryResource } from "./resource-library-resource.entity"

export type ResourceLibraryResourceFields = Pick<
  ResourceLibraryResource,
  "title" | "description" | "matchingHints" | "linkType" | "url" | "documentId"
>

/** What the public file link signs: the stored path of one resource's own file. */
export type PublicResourceFile = { storageRelativePath: string }

@Injectable()
export class ResourceLibraryResourceRepository {
  constructor(private readonly transactionService: TransactionService) {}

  findOneInLibrary(
    connectScope: RequiredConnectScope,
    resourceLibraryId: string,
    resourceId: string,
  ): Promise<ResourceLibraryResource | null> {
    return this.connectRepo()
      .find(connectScope, { where: { id: resourceId, resourceLibraryId } })
      .then((resources) => resources[0] ?? null)
  }

  listByLibrary(
    connectScope: RequiredConnectScope,
    resourceLibraryId: string,
  ): Promise<ResourceLibraryResource[]> {
    return this.connectRepo().find(connectScope, {
      where: { resourceLibraryId },
      order: { position: "ASC" },
    })
  }

  /** Adds the resource after the last one of its library. */
  async appendToLibrary(
    connectScope: RequiredConnectScope,
    resourceLibraryId: string,
    fields: ResourceLibraryResourceFields,
  ): Promise<ResourceLibraryResource> {
    const last = await this.connectRepo().find(connectScope, {
      where: { resourceLibraryId },
      order: { position: "DESC" },
      take: 1,
    })
    return this.connectRepo().createAndSave(connectScope, {
      ...fields,
      resourceLibraryId,
      position: (last[0]?.position ?? -1) + 1,
    })
  }

  async updateFields(
    connectScope: RequiredConnectScope,
    resourceId: string,
    fields: ResourceLibraryResourceFields,
  ): Promise<void> {
    await this.connectRepo().updateManyBy({ connectScope, where: { id: resourceId }, fields })
  }

  /** Hard delete: a resource has no history to keep, and its row holds the link to its file. */
  deleteOne(connectScope: RequiredConnectScope, resourceId: string): Promise<boolean> {
    return this.connectRepo().deleteOneById({ connectScope, id: resourceId, softDelete: false })
  }

  async deleteByLibrary(connectScope: RequiredConnectScope, resourceLibraryId: string) {
    await this.connectRepo().deleteManyBy({
      connectScope,
      where: { resourceLibraryId },
      softDelete: false,
    })
  }

  /** How many resources of the project point at this file: its storage is freed at zero. */
  countByDocument(connectScope: RequiredConnectScope, documentId: string): Promise<number> {
    return this.repo().countBy({
      organizationId: connectScope.organizationId,
      projectId: connectScope.projectId,
      documentId,
    })
  }

  /**
   * The only read of the public, unauthenticated file link. It returns a path when, and only
   * when, the resource belongs to that library of that project and its file is an uploaded
   * `resourceLibrary` document of the same project. No other kind of document can come out.
   */
  async findPublicFile({
    organizationId,
    projectId,
    resourceLibraryId,
    resourceId,
  }: {
    organizationId: string
    projectId: string
    resourceLibraryId: string
    resourceId: string
  }): Promise<PublicResourceFile | null> {
    const resource = await this.repo().findOne({
      where: {
        id: resourceId,
        resourceLibraryId,
        organizationId,
        projectId,
        linkType: "file",
        resourceLibrary: { id: resourceLibraryId, organizationId, projectId },
        document: {
          organizationId,
          projectId,
          sourceType: "resourceLibrary",
          uploadStatus: "uploaded",
        },
      },
      relations: { resourceLibrary: true, document: true },
    })
    const storageRelativePath = resource?.document?.storageRelativePath
    return storageRelativePath ? { storageRelativePath } : null
  }

  private connectRepo(): ConnectRepository<ResourceLibraryResource> {
    return new ConnectRepository(this.repo(), "resourceLibraryResource")
  }

  private repo(): Repository<ResourceLibraryResource> {
    return this.transactionService.getManager().getRepository(ResourceLibraryResource)
  }
}
