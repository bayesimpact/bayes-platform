import type { AgentParamsDto } from "@bayes-platform/chat-contracts"
import { presignSpeechInputSchema } from "@bayes-platform/chat-contracts"
import { putFileToSignedUrl } from "@bayes-platform/frontend-lib"
import type { ChatOptions } from "./chat-options"

/** The type of a recording without its codecs (`audio/webm;codecs=opus` is `audio/webm`). */
export function speechMimeTypeOf(recording: Blob): string {
  return recording.type.split(";")[0]?.trim() ?? ""
}

/**
 * Turns a dictation into text: the API signs an upload URL, the recording goes straight to
 * storage, then the API transcribes it in the language the person speaks.
 */
export async function transcribeSpeech(
  { routes, api }: Pick<ChatOptions, "routes" | "api">,
  agent: AgentParamsDto,
  recording: Blob,
  language: string,
  signal: AbortSignal,
): Promise<string> {
  const mimeType = speechMimeTypeOf(recording)
  const { speechDocumentId, uploadUrl } = await api.apiRequest(routes.conversation.presignSpeech, {
    params: agent,
    body: presignSpeechInputSchema.parse({ mimeType, size: recording.size }),
    signal,
  })
  const file = new File([recording], "dictation", { type: mimeType })
  await putFileToSignedUrl(uploadUrl, file, mimeType, signal)
  const { text } = await api.apiRequest(routes.conversation.transcribeSpeech, {
    params: { ...agent, speechDocumentId },
    body: { language },
    signal,
  })
  return text
}
