import type { ReactNode } from "react"
import { useStudioWorkspace } from "../hooks/use-studio-workspace"
import { NoStudioAccessPage } from "./NoStudioAccessPage"

export type StudioAccessGateProps = {
  children: ReactNode
}

/**
 * Opens the app to a person who holds `studio.ui.read` on at least one project, which its owners
 * and admins do. Anyone else gets a page that says why. The API checks each route on its own.
 */
export function StudioAccessGate({ children }: StudioAccessGateProps) {
  const { projects } = useStudioWorkspace()
  if (projects.length === 0) return <NoStudioAccessPage />
  return children
}
