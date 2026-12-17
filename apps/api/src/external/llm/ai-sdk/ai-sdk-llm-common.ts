export {
  extractTextFromContent,
  extractTextFromStreamChunks,
} from "@/external/llm/gateway/raw-stream-chunks"
export {
  RAW_LLM_REQUEST_ATTR,
  RAW_LLM_RESPONSE_ATTR,
  RAW_LLM_RESPONSE_STRIPPED_ATTR,
} from "@/external/llm/telemetry/raw-llm-attributes"

export enum CallOrigin {
  streamChatResponse = "streamChatResponse",
  streamChatResponse_withTools = "streamChatResponse_withTools",
  generateText = "generateText",
  generateStructuredOutput = "generateStructuredOutput",
}
