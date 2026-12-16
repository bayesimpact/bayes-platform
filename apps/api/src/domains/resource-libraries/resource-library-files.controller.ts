import { ResourceLibrariesRoutes } from "@bayes-platform/api-contracts"
import { Controller, Get, Inject, NotFoundException, Param, Res } from "@nestjs/common"
import type { Response } from "express"
import {
  FILE_STORAGE_SERVICE,
  type IFileStorage,
} from "@/domains/documents/storage/file-storage.interface"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ResourceLibrariesService } from "./resource-libraries.service"

/**
 * Public, unauthenticated capability endpoint, so that anonymous and embedded chat users can open
 * a resource file. The link is keyed by the library and resource ids. It only ever signs the path
 * of the file the server stored for that resource: no client gives or changes a storage path.
 * It 302-redirects to a freshly signed storage URL.
 */
@Controller()
export class ResourceLibraryFilesController {
  constructor(
    private readonly resourceLibrariesService: ResourceLibrariesService,
    @Inject(FILE_STORAGE_SERVICE)
    private readonly fileStorageService: IFileStorage,
  ) {}

  @Get(ResourceLibrariesRoutes.downloadResourceFile.path)
  async downloadResourceFile(
    @Param("organizationId") organizationId: string,
    @Param("projectId") projectId: string,
    @Param("resourceLibraryId") resourceLibraryId: string,
    @Param("resourceId") resourceId: string,
    @Res() response: Response,
  ): Promise<void> {
    const ids = [organizationId, projectId, resourceLibraryId, resourceId]
    if (!ids.every(isUuid)) throw new NotFoundException()

    const file = await this.resourceLibrariesService.findPublicResourceFile({
      organizationId,
      projectId,
      resourceLibraryId,
      resourceId,
    })
    if (!file) throw new NotFoundException()

    const signedUrl = await this.fileStorageService.getTemporaryUrl(file.storageRelativePath)
    response.redirect(302, signedUrl)
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** An id that is not a UUID would make the database refuse the query instead of finding nothing. */
function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value)
}
