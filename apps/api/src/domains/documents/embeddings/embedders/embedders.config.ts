import {
  EmbeddingModel,
  EmbeddingProvider,
  getEmbeddingModelMetadata,
} from "@bayes-platform/api-contracts"
import type { ConfigService } from "@nestjs/config"
import { readPositiveIntEnv } from "@/config/positive-int-env"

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
  configService: ConfigService,
  modelName: string,
): HttpEmbedderConfig | undefined {
  if (!isOpenAiCompatibleModel(modelName)) return undefined
  const envKey = HTTP_EMBEDDER_ENV_KEYS[modelName]
  if (!envKey) return undefined
  const url = configService.get<string>(`EMBEDDER_${envKey}_URL`)?.trim()
  if (!url) return undefined
  return {
    url: url.replace(/\/+$/, ""),
    apiKey: configService.get<string>(`EMBEDDER_${envKey}_API_KEY`)?.trim() || undefined,
    servedModelName: configService.get<string>(`EMBEDDER_${envKey}_MODEL`)?.trim() || modelName,
  }
}

/** Name of the variable that makes a model available, for error messages. */
export function getHttpEmbedderUrlVariable(modelName: string): string {
  const envKey = isOpenAiCompatibleModel(modelName) ? HTTP_EMBEDDER_ENV_KEYS[modelName] : undefined
  return envKey ? `EMBEDDER_${envKey}_URL` : "an EMBEDDER_<MODEL>_URL variable"
}

/** Chunks sent to an OpenAI-compatible embedder per request. */
export function getEmbedderBatchSize(configService: ConfigService): number {
  return readPositiveIntEnv(configService, "EMBEDDER_BATCH_SIZE", {
    defaultValue: DEFAULT_EMBEDDER_BATCH_SIZE,
  })
}

/** How long one batch of chunks may take before the request fails. */
export function getEmbedderRequestTimeoutMs(configService: ConfigService): number {
  return readPositiveIntEnv(configService, "EMBEDDER_REQUEST_TIMEOUT_MS", {
    defaultValue: DEFAULT_EMBEDDER_REQUEST_TIMEOUT_MS,
    unitWord: "milliseconds",
  })
}

/** How long a chat turn waits for the query vector before falling back to the default model. */
export function getEmbedderQueryTimeoutMs(configService: ConfigService): number {
  return readPositiveIntEnv(configService, "EMBEDDER_QUERY_TIMEOUT_MS", {
    defaultValue: DEFAULT_EMBEDDER_QUERY_TIMEOUT_MS,
    unitWord: "milliseconds",
  })
}
