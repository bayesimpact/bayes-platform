import { z } from "zod"
import { conversationParamsSchema } from "./conversations.dto"
import { agentParamsSchema } from "./params.dto"

/**
 * The audio types a browser records a dictation in: WebM or Ogg with Opus (Chrome, Firefox), MP4
 * with AAC (Safari). The type names the container alone, without its codecs.
 */
export const SPEECH_MIME_TYPES = ["audio/webm", "audio/ogg", "audio/mp4"] as const

/**
 * Which half of the voice the platform offers: dictating a message (`dictation`) and reading a
 * reply aloud (`readAloud`). Each needs its own audio server, so either may be off.
 */
export const speechAvailabilityOutputSchema = z.object({
  dictation: z.boolean(),
  readAloud: z.boolean(),
})

export type SpeechAvailabilityOutputDto = z.output<typeof speechAvailabilityOutputSchema>

/** The longest dictation, in seconds: the box stops recording when it is reached. */
export const SPEECH_MAX_SECONDS = 120

/** The largest recording of a dictation: two minutes of Opus or AAC take far less. */
export const SPEECH_MAX_BYTES = 10 * 1024 * 1024

/** The recording of a dictation, before its upload. */
export const presignSpeechInputSchema = z.strictObject({
  mimeType: z.enum(SPEECH_MIME_TYPES),
  size: z.number().int().positive().max(SPEECH_MAX_BYTES),
})

export type PresignSpeechInputDto = z.input<typeof presignSpeechInputSchema>

/** Where to upload the recording: a signed URL, valid 15 minutes, that takes a PUT of its bytes. */
export const presignSpeechOutputSchema = z.object({
  speechDocumentId: z.uuid(),
  uploadUrl: z.url(),
})

/** The params of the routes under one recording of a dictation to an agent. */
export const speechParamsSchema = agentParamsSchema.extend({ speechDocumentId: z.uuid() })

/** The language the person speaks, as a BCP 47 tag (`fr-FR`): the app's language. */
const speechLanguageSchema = z.string().min(2).max(35)

/**
 * A dictation needs no language: the model hears it, and one forced on it may translate what the
 * person says. `language` is only a hint, for a caller sure of what the person speaks.
 */
export const transcribeSpeechInputSchema = z.strictObject({
  language: speechLanguageSchema.optional(),
})

/** The params of the spoken version of one of the agent's replies, in its conversation. */
export const replySpeechParamsSchema = conversationParamsSchema.extend({ agentMessageId: z.uuid() })

/** The language a reply is read in: the app's language, the one the person speaks. */
export const replySpeechInputSchema = z.strictObject({ language: speechLanguageSchema })

/** The text of a dictation, which the message box takes. */
export const transcribeSpeechOutputSchema = z.object({ text: z.string() })
