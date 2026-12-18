/** The app under test, the chat widget, its sign-in page and the people who sign in. */
export type Target = {
  baseUrl: string
  /** The origin that serves the chat widget: the launcher script and the chat page. */
  widgetUrl: string
  issuerUrl: string
  /** Who signs in, and owns what a journey prepares. */
  userEmail: string
  /** A second person, for the journeys that need someone to invite. */
  testerEmail: string
  /** A third person, for the journeys where two people review the same session. */
  secondReviewerEmail: string
}

/**
 * Where the journeys run: the `E2E_*` variables first, then the environment of the worktree
 * (`infra/worktree/.env`), then the main checkout's dev servers.
 */
export function resolveTarget(
  env: Record<string, string | undefined>,
  worktreeEnv: Record<string, string | undefined>,
): Target {
  return {
    baseUrl: withoutTrailingSlash(
      env.E2E_BASE_URL || worktreeEnv.WT_ORIGIN || "https://connect.localhost:5177",
    ),
    widgetUrl: withoutTrailingSlash(
      env.E2E_WIDGET_URL || worktreeEnv.WT_AGENT_WIDGET_ORIGIN || "https://connect.localhost:5175",
    ),
    issuerUrl: withoutTrailingSlash(
      env.E2E_OIDC_ISSUER_URL || worktreeEnv.WT_AUTH_ISSUER || "http://localhost:5556",
    ),
    userEmail: env.E2E_USER_EMAIL || "admin@example.org",
    testerEmail: env.E2E_TESTER_EMAIL || "member@example.org",
    secondReviewerEmail: env.E2E_SECOND_REVIEWER_EMAIL || "reviewer@example.org",
  }
}

function withoutTrailingSlash(url: string): string {
  return url.replace(/\/+$/u, "")
}
