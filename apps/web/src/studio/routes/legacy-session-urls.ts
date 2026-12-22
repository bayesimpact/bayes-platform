import { matchPath } from "react-router-dom"
import { PlaygroundRoutes } from "@/common/routes/playground-routes"
import { StudioRoutes } from "./helpers"

/** The pages of an agent's sessions and runs, which moved from the Studio to the playground. */
const SESSION_PAGES = [
  "/as/:agentSessionId",
  "/extraction",
  "/extraction/csv-runs/:csvRunId",
  "/extraction/runs/:extractionRunId",
]

/**
 * The page of the playground that replaces a page of an agent in the Studio, or none
 * when the Studio never had that URL. People may have kept such a URL, in a bookmark or a message.
 */
export function toPlaygroundPath(pathname: string): string | null {
  const editor = matchPath(StudioRoutes.agentEdit.path, pathname)
  if (editor) {
    const { organizationId, projectId, agentId } = editor.params
    if (!organizationId || !projectId || !agentId) return null
    return PlaygroundRoutes.agentEdit.build({ organizationId, projectId, agentId })
  }
  for (const page of SESSION_PAGES) {
    const studioPath: string = `${StudioRoutes.agent.path}${page}`
    const match = matchPath(studioPath, pathname)
    if (!match) continue
    return `${PlaygroundRoutes.agent.path}${page}`.replace(/:(\w+)/g, (_token, name: string) =>
      encodeURIComponent(match.params[name] ?? ""),
    )
  }
  return null
}
