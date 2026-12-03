import type { AgentLinkProps } from "@/common/components/sidebar/list/SidebarAgentSessionList"
import { defineRoute } from "@/common/routes/helpers"
import { runtimeConfig } from "@/config/runtime-config"

/** The page of an agent in the playground, which keeps the Studio's paths under its own base. */
const playgroundAgentPath = defineRoute("/o/:organizationId/p/:projectId/a/:agentId")

/**
 * The page of an agent in the playground (`apps/studio`). Undefined when the install sets no
 * `playgroundUrl`: it does not serve the playground.
 */
export function playgroundAgentUrl(
  ids: AgentLinkProps,
  playgroundUrl: string | undefined = runtimeConfig.playgroundUrl,
): string | undefined {
  const base = playgroundUrl?.trim().replace(/\/+$/, "")
  if (!base) return undefined
  return `${base}${playgroundAgentPath.build(ids)}`
}

/** Whether the install serves the playground, so the Studio links to it. */
export function hasPlayground(playgroundUrl: string | undefined = runtimeConfig.playgroundUrl) {
  return Boolean(playgroundUrl?.trim())
}
