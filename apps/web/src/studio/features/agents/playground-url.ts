import { runtimeConfig } from "@/config/runtime-config"

export type PlaygroundAgentIds = {
  organizationId: string
  projectId: string
  agentId: string
}

/**
 * The page of an agent in the playground (`apps/studio`), which keeps the Studio's paths under its
 * own base. Undefined when the install sets no `playgroundUrl`: it does not serve the playground.
 */
export function playgroundAgentUrl(
  { organizationId, projectId, agentId }: PlaygroundAgentIds,
  playgroundUrl: string | undefined = runtimeConfig.playgroundUrl,
): string | undefined {
  const base = playgroundUrl?.trim().replace(/\/+$/, "")
  if (!base) return undefined
  return `${base}/o/${organizationId}/p/${projectId}/a/${agentId}`
}
