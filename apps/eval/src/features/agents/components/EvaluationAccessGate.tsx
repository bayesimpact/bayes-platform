import type { ReactNode } from "react"
import { hasEvaluationAccess } from "../evaluation-access"
import { useEvaluationWorkspace } from "../hooks/use-evaluation-workspace"

export type EvaluationAccessGateProps = {
  /** What a person the app holds nothing for sees in its place. */
  fallback: ReactNode
  children: ReactNode
}

/**
 * Opens the app to a person it holds something for (`hasEvaluationAccess`), and shows anyone else
 * the fallback. The API checks each route on its own.
 */
export function EvaluationAccessGate({ fallback, children }: EvaluationAccessGateProps) {
  return hasEvaluationAccess(useEvaluationWorkspace()) ? children : fallback
}
