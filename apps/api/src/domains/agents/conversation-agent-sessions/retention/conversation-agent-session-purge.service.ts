import { Inject, Injectable, Logger } from "@nestjs/common"
import { InjectDataSource } from "@nestjs/typeorm"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { DataSource, type EntityManager, In, IsNull, Raw } from "typeorm"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { PdfPagesService } from "@/domains/documents/pdf-pages/pdf-pages.service"
import {
  FILE_STORAGE_SERVICE,
  type IFileStorage,
} from "@/domains/documents/storage/file-storage.interface"
import { SPOKEN_AUDIO_FORMAT } from "@/external/speech/speech.ports"
import { AgentMessage } from "../../shared/agent-session-messages/agent-message.entity"
import { AgentMessageAttachmentDocument } from "../../shared/agent-session-messages/agent-message-attachment-document.entity"
import { AgentMessageFeedback } from "../../shared/agent-session-messages/feedback/agent-message-feedback.entity"
import { STREAM_TIMEOUT_MS } from "../../shared/agent-session-messages/stream-recovery"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConversationFormsService } from "../../shared/conversation-forms/conversation-forms.service"
import { replySpeechPath } from "../../shared/speech/reply-speech.service"
import { ConversationAgentSession } from "../conversation-agent-session.entity"

/** What is needed to remove a deleted document's source object and rendered pages from storage. */
type StoredDocumentFiles = { storageRelativePath: string; pdfPageCount: number | null }

/**
 * GDPR content purge: empties everything user-generated in a conversation
 * session while KEEPING every row. Analytics count session/message rows,
 * roles, timestamps and categories — none of that is touched (issue #208).
 *
 * A session is purged once, so one with a turn in progress is left as it is: the answer would be
 * stored after the purge and never erased. The next nightly run takes it.
 */
@Injectable()
export class ConversationAgentSessionPurgeService {
  private readonly logger = new Logger(ConversationAgentSessionPurgeService.name)

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(FILE_STORAGE_SERVICE) private readonly fileStorage: IFileStorage,
    private readonly pdfPagesService: PdfPagesService,
    private readonly conversationFormsService: ConversationFormsService,
  ) {}

  async purgeSessionContent(sessionId: string): Promise<{ purged: boolean }> {
    const deletedDocumentFiles: StoredDocumentFiles[] = []

    const purged = await this.dataSource.transaction(async (entityManager) => {
      const session = await entityManager.findOne(ConversationAgentSession, {
        where: { id: sessionId },
      })
      if (!session || session.purgedAt) return false
      if (await this.hasTurnInProgress(entityManager, session)) return false

      deletedDocumentFiles.push(...(await this.purgeSessionMessages(entityManager, sessionId)))
      // The forms hold answers only: the rows go.
      await this.conversationFormsService.deleteForSession(entityManager, sessionId)

      await entityManager.update(
        ConversationAgentSession,
        { id: sessionId },
        { title: null, purgedAt: new Date() },
      )
      return true
    })

    await this.deleteStoredFiles(deletedDocumentFiles, sessionId)
    return { purged }
  }

  /**
   * Same purge for an embed (public) session: the session row, its categories
   * and timestamps stay for stats, but externalVisitorId is also cleared so
   * the purged session no longer links to a person.
   */
  async purgePublicSessionContent(sessionId: string): Promise<{ purged: boolean }> {
    const deletedDocumentFiles: StoredDocumentFiles[] = []

    const purged = await this.dataSource.transaction(async (entityManager) => {
      // Loaded by entity name: importing the PublicAgentSession entity here
      // would be a cross-domain entity import (no-cross-domain-entity-import).
      const session = (await entityManager.findOne("PublicAgentSession", {
        where: { id: sessionId },
      })) as { id: string; purgedAt: Date | null } | null
      if (!session || session.purgedAt) return false
      if (await this.hasTurnInProgress(entityManager, session)) return false

      deletedDocumentFiles.push(...(await this.purgeSessionMessages(entityManager, sessionId)))
      await this.conversationFormsService.deleteForSession(entityManager, sessionId)

      await entityManager.update(
        "PublicAgentSession",
        { id: sessionId },
        { title: null, externalVisitorId: null, purgedAt: new Date() },
      )
      return true
    })

    await this.deleteStoredFiles(deletedDocumentFiles, sessionId)
    return { purged }
  }

  /**
   * Whether a message of the session was written in the last {@link STREAM_TIMEOUT_MS}. A stream
   * touches its message while it makes progress, and the title comes just after the answer.
   *
   * A sub-agent writes its form in its own session during a turn of the parent's, so the parent's
   * messages count too. Those of a purged parent do not: the purge itself wrote them last.
   */
  private hasTurnInProgress(
    entityManager: EntityManager,
    { id, parentSessionId }: { id: string; parentSessionId?: string | null },
  ): Promise<boolean> {
    // Compared in the database, as the sweep does: the column holds no time zone.
    const updatedAt = Raw((column) => `${column} > now() - :window * interval '1 millisecond'`, {
      window: STREAM_TIMEOUT_MS,
    })
    return entityManager.exists(AgentMessage, {
      where: [
        { sessionId: id, updatedAt },
        ...(parentSessionId
          ? [
              {
                sessionId: parentSessionId,
                updatedAt,
                conversationAgentSession: { purgedAt: IsNull() },
              },
            ]
          : []),
      ],
    })
  }

  /** Empties the messages of a session; returns the stored files of the deleted documents. */
  private async purgeSessionMessages(
    entityManager: EntityManager,
    sessionId: string,
  ): Promise<StoredDocumentFiles[]> {
    const deletedDocumentFiles: StoredDocumentFiles[] = []

    const messages = await entityManager.find(AgentMessage, {
      where: { sessionId },
      select: {
        id: true,
        role: true,
        organizationId: true,
        projectId: true,
        documentId: true,
        attachmentDocumentId: true,
      },
    })
    const messageIds = messages.map((message) => message.id)

    // The spoken version of a reply says its text: it goes with it. A reply never read aloud
    // has no file, and deleting a missing file is no error.
    for (const message of messages) {
      if (message.role !== "assistant") continue
      deletedDocumentFiles.push({
        storageRelativePath: replySpeechPath({
          fileStorage: this.fileStorage,
          connectScope: { organizationId: message.organizationId, projectId: message.projectId },
          agentMessageId: message.id,
          extension: SPOKEN_AUDIO_FORMAT.extension,
        }),
        pdfPageCount: null,
      })
    }

    if (messageIds.length > 0) {
      // Feedback free text is user content; the row and its vote stay for stats.
      await entityManager.update(
        AgentMessageFeedback,
        { agentMessageId: In(messageIds) },
        { content: "" },
      )
    }

    const attachmentDocumentIds = messages
      .map((message) => message.attachmentDocumentId)
      .filter((id): id is string => Boolean(id))
    if (attachmentDocumentIds.length > 0) {
      const attachments = await entityManager.find(AgentMessageAttachmentDocument, {
        where: { id: In(attachmentDocumentIds) },
      })
      deletedDocumentFiles.push(...attachments)
      await entityManager.delete(AgentMessageAttachmentDocument, {
        id: In(attachmentDocumentIds),
      })
    }

    const generatedDocumentIds = messages
      .map((message) => message.documentId)
      .filter((id): id is string => Boolean(id))
    if (generatedDocumentIds.length > 0) {
      // Loaded and deleted by entity name: importing the Document entity here
      // would be a cross-domain entity import (no-cross-domain-entity-import).
      const generatedDocuments = await entityManager.find<StoredDocumentFiles & { id: string }>(
        "Document",
        {
          where: { id: In(generatedDocumentIds) },
          select: { storageRelativePath: true, pdfPageCount: true },
        },
      )
      deletedDocumentFiles.push(...generatedDocuments)
      await entityManager.delete("Document", { id: In(generatedDocumentIds) })
    }

    await entityManager.update(AgentMessage, { sessionId }, { content: "", toolCalls: null })
    return deletedDocumentFiles
  }

  // Storage cleanup happens after commit: a storage hiccup must not resurrect
  // the DB content, and a missing file is not an error.
  private async deleteStoredFiles(
    deletedDocumentFiles: StoredDocumentFiles[],
    sessionId: string,
  ): Promise<void> {
    for (const document of deletedDocumentFiles) {
      // Generated documents may have no stored file (content lives in the row only).
      if (!document.storageRelativePath) continue
      try {
        await Promise.all([
          this.fileStorage.deleteFile(document.storageRelativePath),
          this.pdfPagesService.deleteRenderedPages({
            document,
            fileStorageService: this.fileStorage,
          }),
        ])
      } catch (error) {
        this.logger.warn(
          `Could not delete stored files ${document.storageRelativePath} for purged session ${sessionId}: ${(error as Error).message}`,
        )
      }
    }
  }
}
