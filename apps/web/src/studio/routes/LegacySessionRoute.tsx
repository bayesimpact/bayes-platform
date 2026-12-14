import { useEffect } from "react"
import { useLocation } from "react-router-dom"
import { LoadingRoute } from "@/common/routes/LoadingRoute"
import { NotFoundRoute } from "@/common/routes/NotFoundRoute"
import { toAppHref } from "@/config/runtime-config"
import { toPlaygroundPath } from "./legacy-session-urls"

/**
 * A page of an agent's session or run in the Studio: it opens the same page of the playground,
 * an app of its own, so with a full page load that replaces the URL in the history.
 */
export function LegacySessionRoute() {
  const { pathname, search } = useLocation()
  const playgroundPath = toPlaygroundPath(pathname)

  useEffect(() => {
    if (playgroundPath) window.location.replace(toAppHref(`${playgroundPath}${search}`))
  }, [playgroundPath, search])

  return playgroundPath ? <LoadingRoute /> : <NotFoundRoute />
}
