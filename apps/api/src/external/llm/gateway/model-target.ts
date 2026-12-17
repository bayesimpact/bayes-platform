import type { LanguageModelV3, SharedV3ProviderOptions } from "@ai-sdk/provider"

/**
 * A model with the settings of a call: what the gateway sends a request to.
 * The provider builds it from the call's config (the model, its options, the
 * service tier). A flex call that falls back to the standard tier gets a
 * second target.
 */
export type ModelTarget = {
  model: LanguageModelV3
  temperature?: number
  providerOptions?: SharedV3ProviderOptions
}
