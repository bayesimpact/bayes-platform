import { VERTEX_LOCATIONS, type VertexLocation } from "@bayes-platform/api-contracts"

/** Reads the zones a workspace allows for a Gemini model. */
export interface VertexLocationResolver {
  /** Null: the workspace never chose, the default of the code applies. */
  getVertexLocations(params: { projectId: string; model: string }): Promise<VertexLocation[] | null>
}

/** The DI token of the {@link VertexLocationResolver}, so the LLM providers import no service. */
export const VERTEX_LOCATION_RESOLVER = "VertexLocationResolver"

/**
 * The zone a call runs in: the pick when allowed, else the most protective allowed zone that is at
 * least as protective as the pick. Undefined when there is none.
 */
export function pickVertexLocation({
  requested,
  allowed,
}: {
  requested: VertexLocation | undefined
  allowed: readonly VertexLocation[]
}): VertexLocation | undefined {
  if (requested && allowed.includes(requested)) return requested
  const rank = (location: VertexLocation) => VERTEX_LOCATIONS.indexOf(location)
  const ceiling = requested ? rank(requested) : VERTEX_LOCATIONS.length - 1
  return [...allowed]
    .sort((first, second) => rank(first) - rank(second))
    .find((location) => rank(location) <= ceiling)
}

/**
 * The zones a Gemini model runs in when the workspace never chose: the EU, or the global endpoint
 * for a model Google does not serve from the EU (`servedOutsideEu`).
 */
export function defaultVertexLocations({
  servedOutsideEu,
}: {
  servedOutsideEu: boolean
}): VertexLocation[] {
  return servedOutsideEu ? ["global"] : ["eu"]
}
