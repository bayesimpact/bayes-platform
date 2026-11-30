import type { StudioWorld } from "./factories/studio-world.factory"
import { required } from "./required"

/** The URL of an agent's page, the first of the world by default. */
export function agentUrlOf(world: StudioWorld, agentName?: string): string {
  const agent = required(
    world.agents.find((candidate) => agentName === undefined || candidate.name === agentName),
    `the agent ${agentName ?? "of the world"}`,
  )
  const project = required(
    world.projects.find((candidate) => candidate.id === agent.projectId),
    `the project of ${agent.name}`,
  )
  return `/studio/o/${project.organizationId}/p/${project.id}/a/${agent.id}`
}

/** The URL of a playground conversation of the world's first agent, by its title. */
export function sessionUrlOf(world: StudioWorld, title: string): string {
  const session = required(
    Object.values(world.conversationSessions)
      .flat()
      .find((candidate) => candidate.title === title),
    `the session ${title}`,
  )
  return `${agentUrlOf(world)}/as/${session.id}`
}

/** The router's path of a URL of the app: the URL without the base path. */
export function routerPathOf(url: string): string {
  return url.replace(/^\/studio/, "")
}
