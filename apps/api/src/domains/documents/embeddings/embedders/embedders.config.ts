import {
  EmbeddingModel,
  EmbeddingProvider,
  getEmbeddingModelMetadata,
} from "@bayes-platform/api-contracts"
import type { AppConfig } from "@/config/app-config"

/** Models served by an OpenAI embeddings server; every other model name goes to Vertex. */
export function isOpenAiCompatibleModel(modelName: string): modelName is EmbeddingModel {
  return getEmbeddingModelMetadata(modelName)?.provider === EmbeddingProvider.OpenAiCompatible
}

/**
 * Environment prefix of each OpenAI-compatible model: `EMBEDDER_<KEY>_URL` (base URL of an OpenAI
 * embeddings server, without /v1), `EMBEDDER_<KEY>_API_KEY` and `EMBEDDER_<KEY>_MODEL` (the name
 * the server knows the model by, when it is not the catalog id, e.g. `bge-m3` on Ollama). A model
 * of the catalog with no URL in the environment is simply not offered by the deployment.
 */
const HTTP_EMBEDDER_ENV_KEYS: Partial<Record<EmbeddingModel, string>> = {
  [EmbeddingModel.BgeM3]: "BGE_M3",
}

const DEFAULT_EMBEDDER_BATCH_SIZE = 32
const DEFAULT_EMBEDDER_REQUEST_TIMEOUT_MS = 120_000
const DEFAULT_EMBEDDER_QUERY_TIMEOUT_MS = 3_000

export type HttpEmbedderConfig = {
  url: string
  apiKey: string | undefined
  servedModelName: string
}

export function resolveHttpEmbedderConfig(
  appConfig: AppConfig,
  modelName: string,
): HttpEmbedderConfig | undefined {
  if (!isOpenAiCompatibleModel(modelName)) return undefined
  const envKey = HTTP_EMBEDDER_ENV_KEYS[modelName]
  if (!envKey) return undefined
  const url = appConfig.getString(`EMBEDDER_${envKey}_URL`)
  if (!url) return undefined
  return {
    url: url.replace(/\/+$/, ""),
    apiKey: appConfig.getString(`EMBEDDER_${envKey}_API_KEY`),
    servedModelName: appConfig.getString(`EMBEDDER_${envKey}_MODEL`, modelName),
  }
}

/** Name of the variable that makes a model available, for error messages. */
export function getHttpEmbedderUrlVariable(modelName: string): string {
  const envKey = isOpenAiCompatibleModel(modelName) ? HTTP_EMBEDDER_ENV_KEYS[modelName] : undefined
  return envKey ? `EMBEDDER_${envKey}_URL` : "an EMBEDDER_<MODEL>_URL variable"
}

/** Chunks sent to an OpenAI-compatible embedder per request. */
export function getEmbedderBatchSize(appConfig: AppConfig): number {
  return appConfig.getPositiveInt("EMBEDDER_BATCH_SIZE", DEFAULT_EMBEDDER_BATCH_SIZE)
}

/** How long one batch of chunks may take before the request fails. */
export function getEmbedderRequestTimeoutMs(appConfig: AppConfig): number {
  return appConfig.getPositiveInt(
    "EMBEDDER_REQUEST_TIMEOUT_MS",
    DEFAULT_EMBEDDER_REQUEST_TIMEOUT_MS,
  )
}

/** How long a chat turn waits for the query vector before falling back to the default model. */
export function getEmbedderQueryTimeoutMs(appConfig: AppConfig): number {
  return appConfig.getPositiveInt("EMBEDDER_QUERY_TIMEOUT_MS", DEFAULT_EMBEDDER_QUERY_TIMEOUT_MS)
}
