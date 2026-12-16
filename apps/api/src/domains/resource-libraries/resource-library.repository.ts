import { Injectable } from "@nestjs/common"
import { In, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { ResourceLibrary } from "./resource-library.entity"

/** The libraries of a project. A library comes back with its resources, which the entity loads. */
@Injectable()
export class ResourceLibraryRepository {
  constructor(private readonly transactionService: TransactionService) {}

  createLibrary(connectScope: RequiredConnectScope, title: string): Promise<ResourceLibrary> {
    return this.connectRepo().createAndSave(connectScope, { title })
  }

  listByProject(connectScope: RequiredConnectScope): Promise<ResourceLibrary[]> {
    // `find`, not a query builder: it is what loads each library's resources.
    return this.connectRepo().find(connectScope, {})
  }

  async findOneById(
    connectScope: RequiredConnectScope,
    resourceLibraryId: string,
  ): Promise<ResourceLibrary | null> {
    const [library] = await this.connectRepo().find(connectScope, {
      where: { id: resourceLibraryId },
    })
    return library ?? null
  }

  findByIds(connectScope: RequiredConnectScope, ids: string[]): Promise<ResourceLibrary[]> {
    if (ids.length === 0) return Promise.resolve([])
    return this.connectRepo().find(connectScope, { where: { id: In(ids) } })
  }

  /** Returns false when the project has no such library. */
  async updateTitle(
    connectScope: RequiredConnectScope,
    resourceLibraryId: string,
    title: string,
  ): Promise<boolean> {
    const updated = await this.connectRepo().updateManyBy({
      connectScope,
      where: { id: resourceLibraryId },
      fields: { title },
    })
    return updated > 0
  }

  /**
   * Soft delete, after taking the library away from the agents that use it: a soft delete does
   * not fire the foreign key of that join table.
   */
  async deleteOne(connectScope: RequiredConnectScope, resourceLibraryId: string): Promise<void> {
    await this.transactionService.getManager().query(
      `DELETE FROM "agent_resource_library" WHERE "resource_library_id" IN (
           SELECT "id" FROM "resource_library" WHERE "id" = $1 AND "organization_id" = $2 AND "project_id" = $3
         )`,
      [resourceLibraryId, connectScope.organizationId, connectScope.projectId],
    )
    await this.connectRepo().deleteOneById({ connectScope, id: resourceLibraryId })
  }

  private connectRepo(): ConnectRepository<ResourceLibrary> {
    return new ConnectRepository(this.repo(), "resource-libraries")
  }

  private repo(): Repository<ResourceLibrary> {
    return this.transactionService.getManager().getRepository(ResourceLibrary)
  }
}
