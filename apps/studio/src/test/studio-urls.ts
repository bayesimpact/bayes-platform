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
  return `/playground/o/${project.organizationId}/p/${project.id}/a/${agent.id}`
}

/** The URL of a project of the world, by its name: where its default agent or its empty state shows. */
export function projectUrlOf(world: StudioWorld, projectName: string): string {
  const project = required(
    world.projects.find((candidate) => candidate.name === projectName),
    `the project ${projectName}`,
  )
  return `/playground/o/${project.organizationId}/p/${project.id}`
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
  return url.replace(/^\/playground/, "")
}

/** The pages of the world's extraction agent: a new extraction, and its runs by file name. */
export function extractionUrlsOf(world: StudioWorld) {
  const reader = required(
    world.agents.find((agent) => agent.type === "extraction"),
    "an extraction agent in the world",
  )
  const agentUrl = agentUrlOf(world, reader.name)
  const documentOf = (fileName: string) =>
    required(
      (world.extractionDocuments[reader.id] ?? []).find(
        (document) => document.fileName === fileName,
      ),
      `the document "${fileName}"`,
    )
  return {
    newExtractionUrl: `${agentUrl}/extraction`,
    /** The extraction of the document of that name. */
    runUrl: (fileName: string) => {
      const run = required(
        (world.extractionRuns[reader.id] ?? []).find(
          (candidate) => candidate.documentFileName === fileName,
        ),
        `the extraction of "${fileName}"`,
      )
      return `${agentUrl}/extraction/runs/${run.id}`
    },
    /** The setup of the CSV file of that name, before it runs. */
    csvSetupUrl: (fileName: string) => `${agentUrl}/extraction/csv/${documentOf(fileName).id}`,
    /** The run of the CSV file of that name. */
    csvRunUrl: (fileName: string) => {
      const { id: csvDocumentId } = documentOf(fileName)
      const run = required(
        (world.csvExtractionRuns[reader.id] ?? []).find(
          (candidate) => candidate.csvDocumentId === csvDocumentId,
        ),
        `the CSV run of "${fileName}"`,
      )
      return `${agentUrl}/extraction/csv-runs/${run.id}`
    },
  }
}

/** The agent of that name, or the world's first agent. */
export function agentOf(world: StudioWorld, agentName?: string) {
  return agentName === undefined
    ? required(world.agents[0], "an agent in the world")
    : required(
        world.agents.find((agent) => agent.name === agentName),
        `the agent "${agentName}"`,
      )
}
