import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { Document } from "../document.entity"

export type ResourceLibraryFileFields = Pick<
  Document,
  "id" | "fileName" | "mimeType" | "size" | "storageRelativePath" | "userId"
>

/**
 * The files of resource libraries: the documents whose source type is `resourceLibrary`. Every
 * method sets or requires that source type, so no other document of a project can be read,
 * confirmed or deleted through a resource library.
 */
@Injectable()
export class ResourceLibraryFileRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /** Creates the row in `pending` state: the file is confirmed once its bytes are in storage. */
  createPending(
    connectScope: RequiredConnectScope,
    fields: ResourceLibraryFileFields,
  ): Promise<Document> {
    return this.connectRepo().createAndSave(connectScope, {
      ...fields,
      title: fields.fileName,
      sourceType: "resourceLibrary",
      uploadStatus: "pending",
    })
  }

  async findOne(connectScope: RequiredConnectScope, fileId: string): Promise<Document | null> {
    const [file] = await this.connectRepo().find(connectScope, {
      where: { id: fileId, sourceType: "resourceLibrary" },
    })
    return file ?? null
  }

  async markAsUploaded(connectScope: RequiredConnectScope, fileId: string): Promise<void> {
    await this.connectRepo().updateManyBy({
      connectScope,
      where: { id: fileId, sourceType: "resourceLibrary" },
      fields: { uploadStatus: "uploaded" },
    })
  }

  async deleteOne(connectScope: RequiredConnectScope, fileId: string): Promise<void> {
    await this.connectRepo().deleteManyBy({
      connectScope,
      where: { id: fileId, sourceType: "resourceLibrary" },
    })
  }

  private connectRepo(): ConnectRepository<Document> {
    return new ConnectRepository(this.repo(), "resourceLibraryFile")
  }

  private repo(): Repository<Document> {
    return this.transactionService.getManager().getRepository(Document)
  }
}
