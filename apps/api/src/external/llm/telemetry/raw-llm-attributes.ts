/** The request the model received, as the provider sent it. */
export const RAW_LLM_REQUEST_ATTR = "ai.telemetry.metadata.rawLlmRequest"
/** What the model answered, before any cleaning (stream chunks grouped for reading). */
export const RAW_LLM_RESPONSE_ATTR = "ai.telemetry.metadata.rawLlmResponse"
/** The model's text once cleaned, when the cleaning changed it. */
export const RAW_LLM_RESPONSE_STRIPPED_ATTR = "ai.telemetry.metadata.rawLlmResponseStripped"
