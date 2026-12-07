import type { VertexLocation } from "@bayes-platform/api-contracts"

/** Reads the zones a workspace allows for a Gemini model. */
export interface VertexLocationResolver {
  /** Null: the workspace never chose, the default of the code applies. */
  getVertexLocations(params: { projectId: string; model: string }): Promise<VertexLocation[] | null>
}

/** The DI token of the {@link VertexLocationResolver}, so the LLM providers import no service. */
export const VERTEX_LOCATION_RESOLVER = "VertexLocationResolver"
