import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from "@nestjs/common"
import { v4 } from "uuid"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import {
  FILE_STORAGE_SERVICE,
  type IFileStorage,
} from "@/domains/documents/storage/file-storage.interface"
import type { SpeechToText } from "@/external/speech/speech.ports"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentVoiceService, type PlaygroundRevision } from "./agent-voice.service"
import { toLanguageCode } from "./spoken-text"

/** The file extension of each audio type a browser records a dictation in. */
const EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "mp4",
}

/** How long the upload URL of a recording stays valid. */
const UPLOAD_URL_EXPIRES_IN_SECONDS = 900

/**
 * The person who dictates, and the agent they dictate to. In a playground, the version of the
 * agent it runs, whose voice transcribes.
 */
type Dictator = {
  connectScope: RequiredConnectScope
  agentId: string
  userId: string
  playground?: PlaygroundRevision
}

/**
 * The dictation of a message: the person uploads a recording, then gets its text. The recording
 * belongs to no conversation, since the first message of one is dictated too. Its path holds the
 * agent and the person: another person, or another agent's route, never finds it. It is deleted
 * once read, whether the transcription works or not.
 */
@Injectable()
export class DictationService {
  private readonly logger = new Logger(DictationService.name)

  constructor(
    @Inject(FILE_STORAGE_SERVICE) private readonly fileStorage: IFileStorage,
    private readonly agentVoiceService: AgentVoiceService,
  ) {}

  /** A signed URL to upload one recording of `size` bytes, and the id to transcribe it with. */
  async presign({
    mimeType,
    size,
    ...dictator
  }: Dictator & { mimeType: string; size: number }): Promise<{
    speechDocumentId: string
    uploadUrl: string
  }> {
    await this.getSpeechToText(dictator)
    const extension = EXTENSION_BY_MIME_TYPE[mimeType]
    if (!extension) throw new UnprocessableEntityException("Unknown audio type")
    const speechDocumentId = v4()
    const uploadUrl = await this.fileStorage.generateSignedUploadUrl({
      storagePath: this.pathOf(dictator, speechDocumentId, extension),
      mimeType,
      expiresInSeconds: UPLOAD_URL_EXPIRES_IN_SECONDS,
      contentLength: size,
    })
    return { speechDocumentId, uploadUrl }
  }

  /** The text of an uploaded recording. A recording that is not the caller's answers 404. */
  async transcribe({
    speechDocumentId,
    language,
    abortSignal,
    ...dictator
  }: Dictator & {
    speechDocumentId: string
    /** A hint only: without it, the model hears the language. */
    language?: string
    abortSignal?: AbortSignal
  }): Promise<string> {
    const speechToText = await this.getSpeechToText(dictator)
    const recording = await this.findRecording(dictator, speechDocumentId)
    if (!recording) throw new NotFoundException("Recording not found")
    try {
      const audio = await this.fileStorage.readFile(recording.storageRelativePath)
      return await speechToText.transcribe({
        audio,
        mimeType: recording.mimeType,
        language: language ? toLanguageCode(language) : undefined,
        abortSignal,
      })
    } catch (error) {
      this.logger.warn(`Could not transcribe a dictation: ${(error as Error).message}`)
      throw new BadGatewayException("The dictation could not be transcribed.")
    } finally {
      await this.fileStorage.deleteFile(recording.storageRelativePath)
    }
  }

  /** The server of the agent's dictation. An agent that takes none answers 503. */
  private async getSpeechToText(dictator: Dictator): Promise<SpeechToText> {
    const speechToText = await this.agentVoiceService.findSpeechToText(dictator)
    if (!speechToText) {
      throw new ServiceUnavailableException("This agent takes no dictation.")
    }
    return speechToText
  }

  /** The recording among the paths of the audio types: the upload signed one of them. */
  private async findRecording(
    dictator: Dictator,
    speechDocumentId: string,
  ): Promise<{ storageRelativePath: string; mimeType: string } | null> {
    for (const [mimeType, extension] of Object.entries(EXTENSION_BY_MIME_TYPE)) {
      const storageRelativePath = this.pathOf(dictator, speechDocumentId, extension)
      if (await this.fileStorage.fileExists(storageRelativePath)) {
        return { storageRelativePath, mimeType }
      }
    }
    return null
  }

  private pathOf(
    { connectScope, agentId, userId }: Dictator,
    speechDocumentId: string,
    extension: string,
  ): string {
    return this.fileStorage.buildStorageRelativePath({
      connectScope,
      documentId: `dictations/${agentId}/${userId}/${speechDocumentId}`,
      extension,
    })
  }
}
