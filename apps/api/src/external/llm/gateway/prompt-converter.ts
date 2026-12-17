import {
  getErrorMessage,
  type LanguageModelV3,
  type LanguageModelV3FilePart,
  type LanguageModelV3Message,
  type LanguageModelV3Prompt,
  type LanguageModelV3ToolResultOutput,
  type SharedV3ProviderOptions,
} from "@ai-sdk/provider"
import { isUrlSupported } from "@ai-sdk/provider-utils"
import type {
  AssistantMessage,
  Attachment,
  Message,
  ToolResult,
  UserMessage,
} from "@/external/llm/harness"
import { type DownloadedFile, detectImageMediaType, type UrlDownloader } from "./url-downloader"

type LanguageModelV3AssistantPart = Extract<
  LanguageModelV3Message,
  { role: "assistant" }
>["content"][number]

/** The media type the model is asked about for an image of unknown type. */
const ANY_IMAGE = "image/*"

/**
 * Turns our messages into the prompt of an AI SDK model, as the AI SDK did:
 * the system prompt first, a URL the model reads itself kept as a URL, and
 * the file behind any other URL downloaded and sent inline. One converter per
 * call: a file downloaded for one attempt is not downloaded again for a retry.
 */
export class PromptConverter {
  private readonly downloads = new Map<string, Promise<DownloadedFile>>()

  constructor(private readonly downloader: UrlDownloader) {}

  async convert({
    system,
    messages,
    model,
  }: {
    system?: string
    messages: readonly Message[]
    model: LanguageModelV3
  }): Promise<LanguageModelV3Prompt> {
    const supportedUrls = await model.supportedUrls
    const prompt: LanguageModelV3Prompt = system ? [{ role: "system", content: system }] : []
    for (const message of messages) {
      const converted = await this.convertMessage(message, supportedUrls)
      const previous = prompt.at(-1)
      // The results of one step's tool calls go in one tool message.
      if (converted.role === "tool" && previous?.role === "tool") {
        previous.content.push(...converted.content)
      } else {
        prompt.push(converted)
      }
    }
    return prompt
  }

  private async convertMessage(
    message: Message,
    supportedUrls: Record<string, RegExp[]>,
  ): Promise<LanguageModelV3Message> {
    switch (message.role) {
      case "system":
        return { role: "system", content: message.text }
      case "user":
        return this.convertUserMessage(message, supportedUrls)
      case "assistant":
        return this.convertAssistantMessage(message)
      case "tool":
        return {
          role: "tool",
          content: message.results.map((result) => ({
            type: "tool-result",
            toolCallId: result.callId,
            toolName: result.toolName,
            output: toModelOutput(result),
          })),
        }
    }
  }

  private async convertUserMessage(
    message: UserMessage,
    supportedUrls: Record<string, RegExp[]>,
  ): Promise<LanguageModelV3Message> {
    if (message.attachments.length === 0) {
      return { role: "user", content: [{ type: "text", text: message.text }] }
    }
    const files = await Promise.all(
      message.attachments.map((attachment) => this.convertAttachment(attachment, supportedUrls)),
    )
    return {
      role: "user",
      content: [
        ...(message.text !== "" ? [{ type: "text" as const, text: message.text }] : []),
        ...files,
      ],
    }
  }

  private convertAssistantMessage(message: AssistantMessage): LanguageModelV3Message {
    const parts = message.parts.filter(
      // A text part with no text says nothing, unless the provider attached something to it.
      (part) =>
        message.parts.length === 1 ||
        part.type !== "text" ||
        part.text !== "" ||
        part.providerMetadata !== undefined,
    )
    return {
      role: "assistant",
      content: parts.map((part): LanguageModelV3AssistantPart => {
        const providerOptions = part.providerMetadata as SharedV3ProviderOptions | undefined
        if (part.type === "tool-call") {
          return {
            type: "tool-call",
            toolCallId: part.call.id,
            toolName: part.call.toolName,
            input: part.call.input,
            providerOptions,
          }
        }
        return { type: part.type, text: part.text, providerOptions }
      }),
    }
  }

  private async convertAttachment(
    attachment: Attachment,
    supportedUrls: Record<string, RegExp[]>,
  ): Promise<LanguageModelV3FilePart> {
    const requestedMediaType =
      attachment.type === "image" ? (attachment.mediaType ?? ANY_IMAGE) : attachment.mediaType
    const filename = attachment.type === "file" ? attachment.filename : undefined
    if (attachment.data instanceof Uint8Array) {
      const mediaType =
        attachment.type === "image"
          ? (attachment.mediaType ?? detectImageMediaType(attachment.data) ?? ANY_IMAGE)
          : attachment.mediaType
      return { type: "file", mediaType, filename, data: attachment.data }
    }
    const modelReadsUrl = isUrlSupported({
      url: attachment.data.toString(),
      mediaType: requestedMediaType,
      supportedUrls,
    })
    if (modelReadsUrl) {
      return { type: "file", mediaType: requestedMediaType, filename, data: attachment.data }
    }
    const downloaded = await this.download(attachment.data)
    let mediaType = attachment.mediaType ?? downloaded.mediaType
    if (attachment.type === "image") {
      mediaType = detectImageMediaType(downloaded.data) ?? mediaType ?? ANY_IMAGE
    }
    return {
      type: "file",
      mediaType: mediaType ?? requestedMediaType,
      filename,
      data: downloaded.data,
    }
  }

  private download(url: URL): Promise<DownloadedFile> {
    const key = url.toString()
    let download = this.downloads.get(key)
    if (!download) {
      download = this.downloader.download(url)
      this.downloads.set(key, download)
    }
    return download
  }
}

/** A tool's result as the model reads it: its text, its JSON, or its error message. */
function toModelOutput(result: ToolResult): LanguageModelV3ToolResultOutput {
  if (result.isError) {
    return { type: "error-text", value: getErrorMessage(result.output) }
  }
  if (result.modelOutput) return result.modelOutput as LanguageModelV3ToolResultOutput
  if (typeof result.output === "string") return { type: "text", value: result.output }
  return {
    type: "json",
    value: (result.output === undefined ? null : result.output) as never,
  }
}
