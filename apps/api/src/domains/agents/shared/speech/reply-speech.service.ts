import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import {
  FILE_STORAGE_SERVICE,
  type IFileStorage,
} from "@/domains/documents/storage/file-storage.interface"
import { SPOKEN_AUDIO_FORMAT, type TextToSpeech } from "@/external/speech/speech.ports"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentMessageRepository } from "../agent-session-messages/agent-message.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentVoiceService, type PlaygroundRevision } from "./agent-voice.service"
import { toLanguageCode, toSpokenText } from "./spoken-text"

/**
 * The path of the audio of a reply, under its project. Purging a conversation deletes it with the
 * path of each of its messages.
 */
export function replySpeechPath({
  fileStorage,
  connectScope,
  agentMessageId,
  extension,
}: {
  fileStorage: IFileStorage
  connectScope: RequiredConnectScope
  agentMessageId: string
  extension: string
}): string {
  return fileStorage.buildStorageRelativePath({
    connectScope,
    documentId: `reply-speech/${agentMessageId}`,
    extension,
  })
}

/**
 * The spoken version of an agent's reply. The audio is made on the first request and kept in the
 * bucket, so the next requests only sign a URL. Only the person of the conversation reads it.
 */
@Injectable()
export class ReplySpeechService {
  private readonly logger = new Logger(ReplySpeechService.name)

  constructor(
    @Inject(FILE_STORAGE_SERVICE) private readonly fileStorage: IFileStorage,
    private readonly agentMessageRepository: AgentMessageRepository,
    private readonly agentVoiceService: AgentVoiceService,
  ) {}

  /**
   * A short-lived URL of the audio of a reply. A message that is not a finished reply of this
   * conversation, a conversation that is not the caller's, or a reply with no text to read,
   * answers 404. In a playground, the version it runs reads the reply.
   */
  async getUrl({
    connectScope,
    agentId,
    userId,
    agentSessionId,
    agentMessageId,
    language,
    playground,
  }: {
    connectScope: RequiredConnectScope
    agentId: string
    userId: string
    agentSessionId: string
    agentMessageId: string
    language: string
    playground?: PlaygroundRevision
  }): Promise<string> {
    const textToSpeech = await this.agentVoiceService.findTextToSpeech({
      connectScope,
      agentId,
      playground,
    })
    if (!textToSpeech) {
      throw new ServiceUnavailableException("This agent reads no reply aloud.")
    }
    const message = await this.agentMessageRepository.findWithSession(connectScope, agentMessageId)
    // A reply still streaming has only its first words: its audio would be kept cut short.
    const isCallersReply =
      message?.role === "assistant" &&
      message.status !== "streaming" &&
      message.sessionId === agentSessionId &&
      message.conversationAgentSession?.userId === userId
    const spokenText = isCallersReply ? toSpokenText(message.content) : ""
    if (!spokenText) throw new NotFoundException("Agent message not found")

    const storageRelativePath = replySpeechPath({
      fileStorage: this.fileStorage,
      connectScope,
      agentMessageId,
      extension: SPOKEN_AUDIO_FORMAT.extension,
    })
    if (!(await this.fileStorage.fileExists(storageRelativePath))) {
      await this.synthesize({ textToSpeech, storageRelativePath, text: spokenText, language })
    }
    return this.fileStorage.getTemporaryUrl(storageRelativePath)
  }

  private async synthesize({
    textToSpeech,
    storageRelativePath,
    text,
    language,
  }: {
    textToSpeech: TextToSpeech
    storageRelativePath: string
    text: string
    language: string
  }): Promise<void> {
    let audio: Uint8Array
    try {
      audio = await textToSpeech.synthesize({ text, language: toLanguageCode(language) })
    } catch (error) {
      this.logger.warn(`Could not read a reply aloud: ${(error as Error).message}`)
      throw new BadGatewayException("The reply could not be read aloud.")
    }
    await this.fileStorage.writeFile({
      storageRelativePath,
      content: audio,
      mimeType: SPOKEN_AUDIO_FORMAT.mimeType,
    })
  }
}
