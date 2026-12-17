export const RAW_LLM_REQUEST_ATTR = "ai.telemetry.metadata.rawLlmRequest"
export const RAW_LLM_RESPONSE_ATTR = "ai.telemetry.metadata.rawLlmResponse"
export const RAW_LLM_RESPONSE_STRIPPED_ATTR = "ai.telemetry.metadata.rawLlmResponseStripped"

export {
  extractTextFromContent,
  extractTextFromStreamChunks,
} from "@/external/llm/gateway/raw-stream-chunks"

export enum CallOrigin {
  streamChatResponse = "streamChatResponse",
  streamChatResponse_withTools = "streamChatResponse_withTools",
  generateText = "generateText",
  generateStructuredOutput = "generateStructuredOutput",
}
