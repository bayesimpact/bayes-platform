import { EMBEDDING_MODELS } from "@bayes-platform/studio-contracts"

/** The name the apps show for an embedding model, or its id when the platform has none. */
export const embeddingModelLabelOf = (modelName: string): string =>
  EMBEDDING_MODELS.find((model) => model.name === modelName)?.label ?? modelName
