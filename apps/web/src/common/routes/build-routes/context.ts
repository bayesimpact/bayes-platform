import { createContext, useContext } from "react"
import type { StudioRoutes } from "@/studio/routes/helpers"

type BuildProjectRoute = typeof StudioRoutes.project.build
type BuildAgentRoute = typeof StudioRoutes.agent.build

export interface UseBuildRoutesContextValue {
  build: {
    projectRoute: BuildProjectRoute
    agentRoute: BuildAgentRoute
  }
}

export const BuildRoutesContext = createContext<UseBuildRoutesContextValue | null>(null)

export function useRoutesBuilder() {
  const context = useContext(BuildRoutesContext)
  if (!context) {
    throw new Error("useRoutesBuilder must be used within a RoutesBuilderProvider")
  }
  return context
}
