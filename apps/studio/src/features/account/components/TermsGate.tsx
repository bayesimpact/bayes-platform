import type { ReactNode } from "react"
import { useMe } from "../hooks/use-me"
import { TermsPage } from "./TermsPage"

export type TermsGateProps = {
  children: ReactNode
}

/**
 * Opens the Studio once the person accepted its current terms, and asks for them before, as the
 * Studio of apps/web and the Desk do. The API does not hold back a person who did not accept:
 * the app does.
 */
export function TermsGate({ children }: TermsGateProps) {
  const me = useMe()
  if (!me.user.termsAccepted) return <TermsPage terms={me.currentTerms} />
  return children
}
