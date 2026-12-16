import { randomUUID } from "node:crypto"
import {
  isAllowedMimeType,
  type PresignResourceFileRequestDto,
  type PresignResourceFileResponseDto,
} from "@bayes-platform/api-contracts"
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { extractFileExtension, normalizeUploadedFileName } from "../documents.helpers"
import { FILE_STORAGE_SERVICE, type IFileStorage } from "../storage/file-storage.interface"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ResourceLibraryFileRepository } from "./resource-library-file.repository"

/**
 * The files of resource libraries, stored as documents whose source type is `resourceLibrary`.
 * A client names such a file by its id only: the server picks where it is stored and never takes
 * a storage path back. These files are not embedded: the public file link serves them, agents do
 * not search them.
 */
@Injectable()
export class ResourceLibraryFilesService {
  private readonly logger = new Logger(ResourceLibraryFilesService.name)

  constructor(
    private readonly fileRepository: ResourceLibraryFileRepository,
    @Inject(FILE_STORAGE_SERVICE) private readonly fileStorageService: IFileStorage,
  ) {}

  /** Reserves a file for a browser upload and returns its id with the URL that takes the bytes. */
  async presign({
    connectScope,
    file,
    userId,
  }: {
    connectScope: RequiredConnectScope
    file: PresignResourceFileRequestDto
    userId: string
  }): Promise<PresignResourceFileResponseDto> {
    if (!isAllowedMimeType(file.mimeType)) {
      throw new UnprocessableEntityException(`Invalid file type: ${file.mimeType}.`)
    }
    const fileName = normalizeUploadedFileName(file.fileName)
    const fileId = randomUUID()
    const storageRelativePath = this.fileStorageService.buildStorageRelativePath({
      connectScope,
      documentId: fileId,
      extension: extractFileExtension(fileName),
    })
    const uploadUrl = await this.fileStorageService.generateSignedUploadUrl({
      storagePath: storageRelativePath,
      mimeType: file.mimeType,
      expiresInSeconds: 900, // 15 minutes
      contentLength: file.size,
    })
    await this.fileRepository.createPending(connectScope, {
      id: fileId,
      fileName,
      mimeType: file.mimeType,
      size: file.size,
      storageRelativePath,
      userId,
    })
    return { fileId, uploadUrl }
  }

  /**
   * Checks that the id names a resource file of the caller's project whose bytes are in storage,
   * and returns that id. Any other document, of this project or another, answers like a missing
   * file.
   */
  async confirm(connectScope: RequiredConnectScope, fileId: string): Promise<string> {
    const file = await this.fileRepository.findOne(connectScope, fileId)
    if (!file) throw new NotFoundException(`File ${fileId} not found`)
    if (file.uploadStatus === "uploaded") return file.id

    if (!(await this.fileStorageService.fileExists(file.storageRelativePath))) {
      throw new BadRequestException("Upload is missing")
    }
    await this.fileRepository.markAsUploaded(connectScope, file.id)
    return file.id
  }

  /**
   * Removes the row of a resource file and returns where its bytes are stored, or null when the
   * project has no such file. Other documents are left alone. The caller frees the storage with
   * `deleteStoredFiles` once its transaction has committed.
   */
  async deleteRow(connectScope: RequiredConnectScope, fileId: string): Promise<string | null> {
    const file = await this.fileRepository.findOne(connectScope, fileId)
    if (!file) return null
    await this.fileRepository.deleteOne(connectScope, file.id)
    return file.storageRelativePath
  }

  /** Frees storage after the rows are gone. A failure is logged: it must not bring a file back. */
  async deleteStoredFiles(storageRelativePaths: string[]): Promise<void> {
    for (const storageRelativePath of storageRelativePaths) {
      try {
        await this.fileStorageService.deleteFile(storageRelativePath)
      } catch (error) {
        this.logger.warn(
          `Could not delete the stored resource file ${storageRelativePath}: ${(error as Error).message}`,
        )
      }
    }
  }
}
